import { Box } from '@mui/material';

// Card listing every (course, instructor, semester) a student is approved for.
// Shown on hover of the "+ N more" chip so the whole set is readable without
// leaving the grid; the chip still opens the assignment dialog on click.
export default function ApprovalsTooltipCard({ labels }: { labels: string[] }) {
  return (
    <Box sx={{ px: 2.5, py: 2 }}>
      <Box
        sx={{
          fontSize: 16,
          fontWeight: 700,
          color: '#111827',
          mb: 1.25,
        }}
      >
        All Approvals
      </Box>
      <Box
        component="ul"
        sx={{
          listStyle: 'none',
          m: 0,
          p: 0,
          maxHeight: 260,
          overflowY: 'auto',
        }}
      >
        {labels.map((label, i) => (
          <Box
            component="li"
            key={`${label}-${i}`}
            sx={{
              fontSize: 14,
              lineHeight: 1.7,
              color: '#374151',
              whiteSpace: 'nowrap',
            }}
          >
            {label}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
