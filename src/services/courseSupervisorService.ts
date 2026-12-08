/**
 * Firestore reads behind supervisor resolution. The matching rules are pure,
 * in `@/utils/courseSupervisor`.
 */
import firebase from '@/firebase/firebase_config';
import 'firebase/firestore';
import {
  normalizeCourseKey,
  supervisorFromCourseDoc,
  type CourseCandidate,
  type SupervisorInfo,
} from '@/utils/courseSupervisor';

export type SupervisorMap = Record<string, SupervisorInfo>;

/**
 * Canonical source: every `semesters/{Sem}/courses` doc, keyed by its
 * normalized "${code} : ${instructor}" id.
 */
export async function fetchCanonicalSupervisors(): Promise<SupervisorMap> {
  const semSnap = await firebase.firestore().collection('semesters').get();
  const map: SupervisorMap = {};
  await Promise.all(
    semSnap.docs.map(async (semDoc) => {
      const coursesSnap = await semDoc.ref.collection('courses').get();
      coursesSnap.docs.forEach((courseDoc) => {
        const sup = supervisorFromCourseDoc(courseDoc.data());
        if (sup) map[normalizeCourseKey(courseDoc.id)] = sup;
      });
    })
  );
  return map;
}

/**
 * Fallback source: the top-level `courses` collection, which still holds rows
 * the semester backfill never reached. Fetches only the given course codes.
 *
 * Legacy docs are keyed by class number, so each is indexed by both its doc id
 * and the reconstructed "code : instructor" key; `candidates` feeds the
 * match-by-code-alone last resort.
 */
export async function fetchFallbackSupervisors(
  codes: string[]
): Promise<{ map: SupervisorMap; candidates: CourseCandidate[] }> {
  const db = firebase.firestore();

  // `in` caps out at 30 values per query.
  const batches: string[][] = [];
  for (let i = 0; i < codes.length; i += 30) {
    batches.push(codes.slice(i, i + 30));
  }
  const snaps = await Promise.all(
    batches.map((batch) =>
      db.collection('courses').where('code', 'in', batch).get()
    )
  );

  const map: SupervisorMap = {};
  const candidates: CourseCandidate[] = [];
  snaps.forEach((snap) => {
    snap.docs.forEach((doc) => {
      const data = doc.data();
      const sup = supervisorFromCourseDoc(data);
      if (!sup) return;
      map[normalizeCourseKey(doc.id)] = sup;
      const code = String(data.code ?? '').trim();
      const instructor = Array.isArray(data.professor_names)
        ? String(data.professor_names[0] ?? '')
        : String(data.professor_names ?? '');
      if (code && instructor) {
        map[normalizeCourseKey(`${code} : ${instructor}`)] = sup;
        candidates.push({ code, instructor, supervisor: sup });
      }
    });
  });
  return { map, candidates };
}
