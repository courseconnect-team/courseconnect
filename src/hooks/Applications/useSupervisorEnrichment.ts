'use client';

import * as React from 'react';
import {
  isResolved,
  normalizeCourseKey,
  resolveSupervisor,
  splitCourseKey,
  type CourseCandidate,
  type SupervisorInfo,
} from '@/utils/courseSupervisor';
import {
  fetchCanonicalSupervisors,
  fetchFallbackSupervisors,
  type SupervisorMap,
} from '@/services/courseSupervisorService';

/**
 * Attach each row's supervisor (supervisorFirst / Last / Email), resolved from
 * its `class_codes`.
 *
 * Loads the canonical `semesters/{Sem}/courses` map once. Only when some row
 * fails to resolve against it does it query the legacy top-level `courses`
 * collection, and only for the codes involved — a miss in the canonical map
 * isn't proof the course is unknown. Rows that still don't resolve show
 * "unknown".
 */
export function useSupervisorEnrichment<T extends { class_codes?: string }>(
  rows: T[]
): (T & SupervisorInfo)[] {
  const [courseMap, setCourseMap] = React.useState<SupervisorMap>({});
  const [courseMapLoaded, setCourseMapLoaded] = React.useState(false);
  const [fallbackMap, setFallbackMap] = React.useState<SupervisorMap>({});
  const [fallbackCandidates, setFallbackCandidates] = React.useState<
    CourseCandidate[]
  >([]);

  React.useEffect(() => {
    fetchCanonicalSupervisors()
      .then(setCourseMap)
      .catch(console.error)
      .then(() => setCourseMapLoaded(true));
  }, []);

  const fallbackFetched = React.useRef(false);
  React.useEffect(() => {
    if (!courseMapLoaded || fallbackFetched.current) return;

    const unresolvedCodes = Array.from(
      new Set(
        rows
          .filter(
            (r) =>
              r.class_codes &&
              !isResolved(courseMap[normalizeCourseKey(r.class_codes)])
          )
          .map((r) => splitCourseKey(r.class_codes).code)
          .filter(Boolean)
      )
    );
    if (!unresolvedCodes.length) return;

    fallbackFetched.current = true;
    fetchFallbackSupervisors(unresolvedCodes)
      .then(({ map, candidates }) => {
        setFallbackMap(map);
        setFallbackCandidates(candidates);
      })
      .catch((err) => {
        console.error('Supervisor fallback lookup failed:', err);
        fallbackFetched.current = false; // allow a retry on the next change
      });
  }, [rows, courseMap, courseMapLoaded]);

  return React.useMemo(
    () =>
      rows.map((r) => ({
        ...r,
        ...resolveSupervisor(
          r.class_codes,
          courseMap,
          fallbackMap,
          fallbackCandidates
        ).supervisor,
      })),
    [rows, courseMap, fallbackMap, fallbackCandidates]
  );
}
