/**
 * Creating and undoing admin course assignments.
 *
 * Shared by the row-level Approve action and the approved-instructors dialog,
 * so an assignment made either way carries identical fields — the OnBase
 * export reads them straight off the `assignments` doc.
 *
 * The decisions (requested action, note, which status to restore) are pure
 * functions in `@/utils/assignmentRules`; this module only reads, writes and
 * sends email.
 */
import firebase from '@/firebase/firebase_config';
import 'firebase/firestore';
import { collection, getDoc, getDocs, query, where } from 'firebase/firestore';
import { callFunction } from '@/firebase/functions/callFunction';
import {
  flattenCourseStatuses,
  resolveCourseFieldPath,
} from '@/utils/approvalAssignments';
import {
  priorCourseStatusFor,
  requestedActionFor,
  revertedCourseStatus,
  semesterBucketFor,
  supervisorChangeNote,
  wasCourseAccepted,
  type PriorAssignment,
} from '@/utils/assignmentRules';

// ─── firestore refs ─────────────────────────────────────────────────────────
export const applicationsSubcollection = () =>
  firebase
    .firestore()
    .collection('applications')
    .doc('course_assistant')
    .collection('uid');

export const applicationDoc = (id: string) =>
  applicationsSubcollection().doc(id);

const assignmentsCol = () => firebase.firestore().collection('assignments');

// Point a course's per-course status at its real storage slot. Both halves of a
// course id are free text, so a dotted instructor name ("Smith, John A.") would
// break a dotted field-path string — hence FieldPath segments.
export function courseStatusUpdate(
  courses: unknown,
  courseId: string,
  semester: string | null | undefined
) {
  const segments = resolveCourseFieldPath(
    courses,
    courseId,
    semester ?? undefined
  );
  return new firebase.firestore.FieldPath(...segments);
}

/**
 * Every other assignment this person holds. Matches on student_uid (how docs
 * are keyed here) and ufid (covers rows imported from HR that carry a ufid but
 * no student_uid). Both queries can return the same doc; keyed by id so it
 * counts once.
 *
 * Non-fatal: on failure returns [], so the assignment is still created as a
 * NEW HIRE with no note.
 */
async function fetchPriorAssignments(
  studentUid: string,
  ufid: string
): Promise<PriorAssignment[]> {
  const byId = new Map<string, PriorAssignment>();
  try {
    const col = collection(firebase.firestore(), 'assignments');
    const snaps = await Promise.all([
      getDocs(query(col, where('student_uid', '==', studentUid))),
      ufid
        ? getDocs(query(col, where('ufid', '==', ufid)))
        : Promise.resolve(null),
    ]);
    for (const snap of snaps) {
      snap?.docs.forEach((d) => byId.set(d.id, d.data()));
    }
  } catch (err) {
    console.error(
      'Prior assignment lookup failed; defaulting to NEW HIRE:',
      err
    );
  }
  return Array.from(byId.values());
}

/**
 * Write to the first free id: `${uid}`, then `${uid}-1`, `${uid}-2`, …
 *
 * Not transactional — callers must create one assignment at a time, or two
 * writes can land on the same id and one overwrites the other.
 */
async function writeAssignmentDoc(
  studentUid: string,
  assignment: Record<string, unknown>
): Promise<void> {
  const col = assignmentsCol();
  let ref = col.doc(studentUid);
  for (let counter = 1; (await ref.get()).exists; counter++) {
    ref = col.doc(`${studentUid}-${counter}`);
  }
  await ref.set(assignment);
}

// Notify a student that admin approved them onto a course.
async function sendApproveEmail(assignment: {
  student_uid: string;
  position?: string;
  class_codes: string;
}) {
  try {
    const snap = await applicationDoc(assignment.student_uid).get();
    if (!snap.exists) return;
    const d = snap.data() ?? {};
    await callFunction('sendEmail', {
      type: 'applicationStatusApproved',
      data: {
        user: {
          name: `${d.firstname ?? ''} ${d.lastname ?? ''}`.trim(),
          email: d.email,
        },
        position: assignment.position,
        classCode: assignment.class_codes,
      },
    });
  } catch (error) {
    console.error('Error sending approve email:', error);
  }
}

// Notify a student that admin denied their application. The deny rejects
// the whole application, so name every course on it; sendEmail requires
// classCode to be a string.
export async function sendDenyEmail(studentUid: string) {
  try {
    const snap = await applicationDoc(studentUid).get();
    if (!snap.exists) return;
    const d = snap.data() ?? {};
    const courseIds = Array.from(
      new Set(flattenCourseStatuses(d.courses).map((e) => e.courseId))
    );
    await callFunction('sendEmail', {
      type: 'applicationStatusDenied',
      data: {
        user: {
          name: `${d.firstname ?? ''} ${d.lastname ?? ''}`.trim(),
          email: d.email,
        },
        position: d.position,
        classCode: courseIds.join(', ') || 'your requested courses',
      },
    });
  } catch (error) {
    console.error('Error sending deny email:', error);
  }
}

async function notifyProfessors(
  courseData: Record<string, any> | undefined,
  position: string | undefined
) {
  const emails: string[] | undefined = courseData?.professor_emails
    ?.split?.(';')
    ?.map?.((email: string) => email.trim());
  for (const email of emails ?? []) {
    try {
      await callFunction('sendEmail', {
        type: 'facultyAssignment',
        data: {
          userEmail: email,
          position,
          classCode: courseData?.code,
          semester: courseData?.semester,
        },
      });
    } catch (err) {
      console.error('Error notifying professor:', err);
    }
  }
}

// ─── create ─────────────────────────────────────────────────────────────────
/**
 * Assign a student to one course: writes the assignments doc, flips the
 * application's per-course status to 'accepted', and sends the student and
 * faculty notices.
 */
export async function createAssignment(params: {
  studentUid: string;
  courseId: string;
  semester: string | null;
  hours: string | number;
}): Promise<void> {
  const { studentUid, courseId, hours } = params;
  const doc = await applicationDoc(studentUid).get();
  const app = doc.data() ?? {};
  const courseDoc = await getDoc(
    firebase.firestore().collection('courses').doc(courseId)
  );

  const existingCourses = app.courses || {};
  const semesterBucket = semesterBucketFor(
    existingCourses,
    courseId,
    params.semester
  );
  const priorCourseStatus = priorCourseStatusFor(
    existingCourses,
    courseId,
    semesterBucket
  );

  // Mark the assigned course 'accepted' (admin-assigned), not 'approved'
  // (faculty-approved). The student status page reads per-course state to
  // label "Accepted" — using 'approved' here would flip every other
  // faculty-approved course to "Accepted" too.
  await applicationDoc(studentUid).update(
    'status',
    'Admin_approved',
    courseStatusUpdate(existingCourses, courseId, semesterBucket),
    'accepted'
  );

  // Record the specific semester the admin picked in the assign dialog —
  // not the application's submission-time `available_semesters`, which
  // spans the next 3 terms and would mis-label a Summer hire as Spring
  // when the student applied in the prior term.
  const assignmentSemesters = semesterBucket
    ? [semesterBucket]
    : app.available_semesters;

  const priors = await fetchPriorAssignments(
    studentUid,
    String(app.ufid ?? '').trim()
  );

  const now = new Date();
  const assignment = {
    date: `${now.getMonth() + 1}-${now.getDate()}-${now.getFullYear()}`,
    student_uid: studentUid,
    class_codes: courseId,
    email: app.email,
    name: `${app.firstname ?? ''} ${app.lastname ?? ''}`,
    semesters: assignmentSemesters,
    department: app.department,
    hours: [Number(hours) || 0],
    position: app.position,
    degree: app.degree,
    ufid: app.ufid,
    requested_action: requestedActionFor(assignmentSemesters, priors),
    note: supervisorChangeNote(courseId, assignmentSemesters, priors),
    // Remembered so a later de-assignment can hand the course back to the
    // state it was in.
    prior_course_status: priorCourseStatus,
  };

  await writeAssignmentDoc(studentUid, assignment);
  await notifyProfessors(courseDoc.data(), app.position);
  await sendApproveEmail(assignment);
}

// ─── remove ─────────────────────────────────────────────────────────────────
/**
 * Undo one assignment: drop the assignments doc and hand the course back to
 * the state it held before the admin accepted it.
 *
 * The application's top-level status only reverts once the student holds
 * nothing at all — a student assigned to two courses is still Admin_approved
 * after losing one of them.
 */
export async function removeAssignment(params: {
  studentUid: string;
  assignmentId: string;
  courseId: string;
  semester: string | null;
}): Promise<void> {
  const { studentUid, assignmentId, courseId, semester } = params;

  const assignmentRef = assignmentsCol().doc(assignmentId);
  const priorStatus = (await assignmentRef.get()).data()?.prior_course_status;
  await assignmentRef.delete();

  const doc = await applicationDoc(studentUid).get();
  if (!doc.exists) return;
  const data = doc.data() ?? {};

  const stillAssigned = await getDocs(
    query(
      collection(firebase.firestore(), 'assignments'),
      where('student_uid', '==', studentUid)
    )
  );

  const updates: unknown[] = [];
  if (wasCourseAccepted(data.courses, courseId, semester)) {
    updates.push(
      courseStatusUpdate(data.courses, courseId, semester),
      revertedCourseStatus(priorStatus)
    );
  }
  if (stillAssigned.empty && data.status === 'Admin_approved') {
    updates.push('status', 'Submitted');
  }
  if (updates.length) {
    await (applicationDoc(studentUid).update as any)(...updates);
  }
}

// ─── assignments grid ───────────────────────────────────────────────────────
/** Admin's inline edit of one or more fields on an assignments doc. */
export function updateAssignment(
  assignmentId: string,
  patch: Record<string, unknown>
): Promise<void> {
  return assignmentsCol().doc(assignmentId).update(patch);
}

/**
 * Delete only the assignments doc. Unlike removeAssignment, the application's
 * per-course status is left as it is.
 */
export function deleteAssignment(assignmentId: string): Promise<void> {
  return assignmentsCol().doc(assignmentId).delete();
}

/** Re-send the "you've been assigned" email for an existing assignment. */
export function sendAssignmentEmail(assignment: {
  name?: string;
  email?: string;
  position?: string;
  class_codes?: string;
}): Promise<unknown> {
  return callFunction('sendEmail', {
    type: 'applicationStatusApproved',
    data: {
      user: { name: assignment.name ?? '', email: assignment.email ?? '' },
      position: assignment.position ?? 'TA',
      classCode: assignment.class_codes ?? '',
    },
  });
}
