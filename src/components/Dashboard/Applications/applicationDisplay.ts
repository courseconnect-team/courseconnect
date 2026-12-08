import type { StatusTone } from '@/components/common/AdminDataTable';
import { prettyCourseId } from '@/hooks/useSemesterOptions';
import type { FlatCourseEntry } from '@/utils/approvalAssignments';

// Render a course entry with its semester so users can disambiguate the
// same (course, instructor) appearing across terms.
export function formatCourseLabel(e: FlatCourseEntry): string {
  return e.semester ? `${e.courseId} (${e.semester})` : e.courseId;
}

// Human-readable version of a formatCourseLabel string — runs prettyCourseId
// on the courseId portion while preserving the " (Semester)" suffix.
export function prettyLabel(label: string): string {
  const m = label.match(/^(.*) \(([^)]+)\)$/);
  const courseId = m ? m[1] : label;
  const semester = m ? m[2] : null;
  const pretty = prettyCourseId(courseId);
  return semester ? `${pretty} (${semester})` : pretty;
}

// ─── status display ─────────────────────────────────────────────────────────
export function statusToTone(status?: string): StatusTone {
  const s = (status || '').toLowerCase();
  if (s.includes('approved')) return 'success';
  if (s.includes('denied')) return 'danger';
  if (s.includes('pending')) return 'warning';
  return 'neutral';
}

export function prettyStatus(status?: string): string {
  if (!status) return 'Pending';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
