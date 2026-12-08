/**
 * Decisions made when an admin assigns a student to a course, or undoes one.
 *
 * Pure so the rules can be tested without Firestore; the reads and writes live
 * in `src/services/assignmentService.ts`.
 */
import { normalizeCourseKey, splitCourseKey } from './courseSupervisor';
import { normalizeSemesters, semesterRank } from './semester';
import {
  flattenCourseStatuses,
  normalizeSemesterName,
} from './approvalAssignments';

export const SUPERVISOR_CHANGE_NOTE = 'Supervisor Change';

export type RequestedAction = 'NEW HIRE' | 'REAPPOINT';

/** The fields these rules read off the student's other assignments docs. */
export interface PriorAssignment {
  class_codes?: unknown;
  semesters?: unknown;
}

/** All recognizable semester ranks in a `semesters` field. */
function ranksOf(semesters: unknown): number[] {
  return normalizeSemesters(semesters)
    .map(semesterRank)
    .filter((r): r is number => r != null);
}

/** Latest rank in a `semesters` field, or null if none can be read. */
function latestRank(semesters: unknown): number | null {
  const ranks = ranksOf(semesters);
  return ranks.length ? Math.max(...ranks) : null;
}

/** Instructor half of a course key, normalized for comparison; '' if absent. */
function instructorOf(classCodes: unknown): string {
  return splitCourseKey(String(classCodes ?? ''))
    .instructor.replace(/\s*,\s*/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Which semester bucket of the application a course sits in. The assign
 * dialog normally passes it; legacy labels without one fall back to the first
 * bucket holding that course.
 */
export function semesterBucketFor(
  courses: unknown,
  courseId: string,
  semester: string | null
): string | null {
  if (semester) return semester;
  if (!courses || typeof courses !== 'object') return null;
  for (const [semKey, val] of Object.entries(courses)) {
    if (val && typeof val === 'object' && courseId in val) return semKey;
  }
  return null;
}

/**
 * The course's status before the admin accepted it — 'approved' when a
 * professor signed off, 'applied' when the admin assigned a course no
 * professor approved. Remembered on the assignment so undoing it can restore
 * this state.
 */
export function priorCourseStatusFor(
  courses: unknown,
  courseId: string,
  semester: string | null
): string {
  return (
    flattenCourseStatuses(courses).find(
      (e) =>
        normalizeCourseKey(e.courseId) === normalizeCourseKey(courseId) &&
        (!semester ||
          normalizeSemesterName(e.semester) === normalizeSemesterName(semester))
    )?.status ?? 'approved'
  );
}

/**
 * REAPPOINT if the student holds an assignment in any semester strictly
 * earlier than the one being assigned; otherwise NEW HIRE. A second course in
 * the same term is still a new hire. An unreadable new semester is NEW HIRE.
 */
export function requestedActionFor(
  newSemesters: unknown,
  priors: PriorAssignment[]
): RequestedAction {
  const newRank = latestRank(newSemesters);
  if (newRank == null) return 'NEW HIRE';
  const hasEarlier = priors.some((p) =>
    ranksOf(p.semesters).some((r) => r < newRank)
  );
  return hasEarlier ? 'REAPPOINT' : 'NEW HIRE';
}

/**
 * SUPERVISOR_CHANGE_NOTE when the student's most recent earlier semester was
 * under a different supervisor (the instructor half of the course key,
 * "EEL3135 : Wong,Tan Foon" → "Wong,Tan Foon"); otherwise ''.
 *
 * "Most recent earlier semester" is found by comparing semesters, not by the
 * `${uid}-N` doc-id counter: ids follow creation order (a backfilled older
 * term gets a higher N) and the bare `${uid}` id is reused once deleted.
 *
 * Every assignment in that semester counts: a student who held two courses
 * then and stays with either supervisor is not a change. Prior assignments
 * whose key carries no instructor (legacy section numbers) can't be compared
 * and are skipped; if none in that semester can be compared, no note is
 * written rather than guessing.
 */
export function supervisorChangeNote(
  newClassCodes: unknown,
  newSemesters: unknown,
  priors: PriorAssignment[]
): string {
  const newInstructor = instructorOf(newClassCodes);
  const newRank = latestRank(newSemesters);
  if (!newInstructor || newRank == null) return '';

  const earlier = priors
    .flatMap((p) => ranksOf(p.semesters))
    .filter((r) => r < newRank);
  if (!earlier.length) return '';
  const prevRank = Math.max(...earlier);

  const prevInstructors = priors
    .filter((p) => ranksOf(p.semesters).includes(prevRank))
    .map((p) => instructorOf(p.class_codes))
    .filter(Boolean);
  if (!prevInstructors.length) return '';

  return prevInstructors.includes(newInstructor) ? '' : SUPERVISOR_CHANGE_NOTE;
}

/**
 * Whether undoing an assignment should revert the course's slot: only when
 * that slot is still 'accepted'. The same course can be accepted in two terms,
 * and reverting the wrong one would strip a still-live assignment.
 */
export function wasCourseAccepted(
  courses: unknown,
  courseId: string,
  semester: string | null
): boolean {
  return flattenCourseStatuses(courses).some(
    (e) =>
      normalizeCourseKey(e.courseId) === normalizeCourseKey(courseId) &&
      (!semester ||
        !e.semester ||
        normalizeSemesterName(e.semester) ===
          normalizeSemesterName(semester)) &&
      e.status.trim().toLowerCase() === 'accepted'
  );
}

/**
 * The status to restore a course to when its assignment is undone. Older
 * assignments predate `prior_course_status`; they fall back to 'approved',
 * which is what all but the admin-overrode case was.
 */
export function revertedCourseStatus(priorStatus: unknown): string {
  const s = String(priorStatus ?? '').trim();
  return s && s !== 'accepted' ? s : 'approved';
}
