import { Box } from '@mui/material';
import type { SemesterWarning } from '@/utils/onbaseExport';

/**
 * Shown after an OnBase export that left Semester/Year blank on some rows
 * because the stored value couldn't be split into a term and a year.
 */
export default function SemesterWarningBanner({
  warnings,
}: {
  warnings: SemesterWarning[];
}) {
  if (!warnings.length) return null;
  return (
    <Box
      sx={{
        mb: 1.5,
        p: 1.5,
        border: '1px solid #FCD34D',
        backgroundColor: '#FFFBEB',
        borderRadius: '8px',
        fontSize: 13,
        color: '#92400E',
      }}
    >
      <Box sx={{ fontWeight: 600, mb: 0.5 }}>
        {warnings.length} row(s) exported with a blank Semester/Year
      </Box>
      The stored value could not be split into a term and a four-digit year, so
      both fields were left empty rather than guessed. Fix these rows and
      re-export before sending to OnBase:{' '}
      {warnings
        .slice(0, 5)
        .map((w) => `${w.name || w.ufid || 'unknown'} (${w.raw || 'blank'})`)
        .join(', ')}
      {warnings.length > 5 && `, +${warnings.length - 5} more`}
    </Box>
  );
}
