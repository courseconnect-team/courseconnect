'use client';

import * as React from 'react';
import {
  ALL_SEMESTERS,
  buildSemesterOptions,
  filterBySemester,
  type SemesterBearing,
} from '@/utils/semesterFilter';

/**
 * Semester dropdown state over a set of rows: the options (built from the rows
 * actually present, with counts) and the rows matching the current choice.
 *
 * A choice can outlive its rows (the last assignment for a semester deleted);
 * it then falls back to "all" so the table never sits empty unexplained.
 */
export function useSemesterFilter<T extends SemesterBearing>(rows: T[]) {
  const [semesterFilter, setSemesterFilter] =
    React.useState<string>(ALL_SEMESTERS);

  const semesterOptions = React.useMemo(
    () => buildSemesterOptions(rows),
    [rows]
  );

  const filteredRows = React.useMemo(
    () => filterBySemester(rows, semesterFilter),
    [rows, semesterFilter]
  );

  React.useEffect(() => {
    if (
      semesterFilter !== ALL_SEMESTERS &&
      !semesterOptions.some((o) => o.value === semesterFilter)
    ) {
      setSemesterFilter(ALL_SEMESTERS);
    }
  }, [semesterOptions, semesterFilter]);

  return { semesterFilter, setSemesterFilter, semesterOptions, filteredRows };
}
