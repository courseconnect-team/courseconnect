import { Box, MenuItem, Select } from '@mui/material';
import type { ColumnDef, VisibilityState } from '@tanstack/react-table';
import { toast } from 'react-hot-toast';

import { afterPaint } from '@/utils/afterPaint';

import type { Assignment } from '@/hooks/Applications/useAssignments';
import {
  PROXY_EMAIL,
  PROXY_FIRST,
  PROXY_LAST,
  PROXY_UFID,
  computeFte,
  formatDuties,
  positionType,
} from '@/utils/onbaseExport';

import EditableNumberField from './EditableNumberField';
import EditableTextField from './EditableTextField';

/** What the table shows: an assignment with its supervisor resolved. */
export type AssignmentRow = Assignment & {
  supervisorFirst?: string;
  supervisorLast?: string;
  supervisorEmail?: string;
};

export type UpdateAssignmentField = (
  id: string,
  patch: Partial<Omit<Assignment, 'id'>>
) => Promise<void>;

export const REQUESTED_ACTIONS = [
  'NEW HIRE',
  'REAPPOINT',
  'TERMINATE',
  'LEAVE',
  'OPS SEMESTER BREAK',
];

// By default, show only the high-signal columns. Everything else is still
// CSV-exportable via the column-visibility menu.
export const DEFAULT_HIDDEN: VisibilityState = {
  supervisor_ufid: false,
  supervisorFirstName: false,
  supervisorLastName: false,
  supervisorEmail: false,
  proxyUfid: false,
  proxyFirstName: false,
  proxyLastName: false,
  proxyEmail: false,
  action: true,
  pid: false,
  pname: false,
  start_date: false,
  end_date: false,
  percentage: false,
  annual_rate: false,
  biweekly_rate: false,
  hr: false,
  target_amount: false,
  title: false,
  class_codes: false,
  Imported: false,
  remote: false,
};

/**
 * Columns of the admin assignments grid. The editable ones (Hours, Requested
 * Action, Special Instructions, Payroll Notes, Note) save through `updateField`.
 */
export function buildAssignmentColumns(
  updateField: UpdateAssignmentField
): ColumnDef<AssignmentRow, any>[] {
  return [
    {
      id: 'ufid',
      header: 'Student UFID',
      accessorKey: 'ufid',
      cell: ({ getValue }) => (
        <Box
          component="code"
          sx={{
            fontSize: 12,
            fontFamily:
              'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
            color: '#6B7280',
          }}
        >
          {(getValue() as string) || '—'}
        </Box>
      ),
      size: 140,
    },
    {
      id: 'firstName',
      header: 'First Name',
      accessorKey: 'firstName',
      cell: ({ getValue }) => (
        <Box sx={{ fontWeight: 500, color: '#111827' }}>
          {(getValue() as string)?.trim() || '—'}
        </Box>
      ),
      size: 130,
    },
    {
      id: 'lastName',
      header: 'Last Name',
      accessorKey: 'lastName',
      cell: ({ getValue }) => (
        <Box sx={{ fontWeight: 500, color: '#111827' }}>
          {(getValue() as string)?.trim() || '—'}
        </Box>
      ),
      size: 130,
    },
    {
      id: 'email',
      header: 'Email',
      accessorKey: 'email',
      cell: ({ getValue }) => (getValue() as string) || '—',
      size: 220,
    },
    {
      id: 'class_codes_display',
      header: 'Course',
      accessorKey: 'class_codes',
      cell: ({ getValue }) => {
        const v = getValue() as string | undefined;
        return v ? (
          <Box sx={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</Box>
        ) : (
          <span style={{ color: '#9CA3AF' }}>—</span>
        );
      },
      size: 140,
    },
    {
      id: 'position',
      header: 'Position',
      accessorFn: (r) => positionType(r.degree),
      size: 90,
    },
    {
      id: 'semester',
      header: 'Semester',
      accessorFn: (r) => r.semesters?.[0] ?? '—',
      size: 140,
    },
    {
      id: 'hours',
      header: 'Hours',
      accessorFn: (r) =>
        Array.isArray(r.hours) && typeof r.hours[0] === 'number'
          ? r.hours[0]
          : '',
      cell: ({ row, getValue }) => (
        <EditableNumberField
          value={getValue() as number | ''}
          ariaLabel="Hours per week"
          onCommit={(h) => {
            // Only the first entry is used (export, FTE); keep any others.
            const rest = Array.isArray(row.original.hours)
              ? row.original.hours.slice(1)
              : [];
            toast.promise(
              afterPaint().then(() =>
                updateField(row.original.id, { hours: [h, ...rest] })
              ),
              {
                loading: 'Saving hours…',
                success: `Hours set to ${h}`,
                error: 'Could not save the hours',
              }
            );
          }}
        />
      ),
      size: 80,
    },
    {
      id: 'date',
      header: 'Timestamp',
      accessorKey: 'date',
      cell: ({ getValue }) => (getValue() as string) || '—',
      sortingFn: (rowA, rowB, columnId) => {
        const parse = (v: unknown) => {
          if (typeof v !== 'string' || !v) return 0;
          const [m, d, y] = v.split('-').map(Number);
          return new Date(y, m - 1, d).getTime();
        };
        return parse(rowA.getValue(columnId)) - parse(rowB.getValue(columnId));
      },
      size: 130,
    },
    {
      id: 'degree',
      header: 'Degree',
      accessorKey: 'degree',
      cell: ({ getValue }) => (getValue() as string) || '—',
      size: 100,
    },
    {
      id: 'supervisor_ufid',
      header: 'Supervisor UFID',
      accessorKey: 'supervisor_ufid',
      size: 150,
    },
    {
      id: 'supervisorFirstName',
      header: 'Supervisor First',
      accessorKey: 'supervisorFirst',
      size: 150,
    },
    {
      id: 'supervisorLastName',
      header: 'Supervisor Last',
      accessorKey: 'supervisorLast',
      size: 150,
    },
    {
      id: 'supervisorEmail',
      header: 'Supervisor Email',
      accessorKey: 'supervisorEmail',
      size: 200,
    },
    {
      id: 'proxyUfid',
      header: 'Proxy UFID',
      accessorFn: () => PROXY_UFID,
      size: 130,
    },
    {
      id: 'proxyFirstName',
      header: 'Proxy First',
      accessorFn: () => PROXY_FIRST,
      size: 130,
    },
    {
      id: 'proxyLastName',
      header: 'Proxy Last',
      accessorFn: () => PROXY_LAST,
      size: 130,
    },
    {
      id: 'proxyEmail',
      header: 'Proxy Email',
      accessorFn: () => PROXY_EMAIL,
      size: 170,
    },
    {
      id: 'action',
      header: 'Requested Action',
      accessorFn: (r) => r.requested_action ?? 'NEW HIRE',
      cell: ({ row }) => {
        const current = row.original.requested_action ?? 'NEW HIRE';
        return (
          <Select
            value={current}
            size="small"
            variant="standard"
            disableUnderline
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const action = e.target.value as string;
              // toast.promise shows the loading toast now; the write waits a
              // frame so it's on screen before the table re-renders.
              toast.promise(
                afterPaint().then(() =>
                  updateField(row.original.id, { requested_action: action })
                ),
                {
                  loading: 'Saving requested action…',
                  success: `Requested action set to ${action}`,
                  error: 'Could not save the requested action',
                }
              );
            }}
            sx={{
              fontSize: 13,
              fontWeight: 500,
              '& .MuiSelect-select': { py: 0.25 },
            }}
          >
            {REQUESTED_ACTIONS.map((opt) => (
              <MenuItem key={opt} value={opt} sx={{ fontSize: 13 }}>
                {opt}
              </MenuItem>
            ))}
          </Select>
        );
      },
      size: 160,
    },
    {
      id: 'ece_special_instructions',
      header: 'ECE - Special Instructions',
      accessorKey: 'ece_special_instructions',
      cell: ({ row }) => (
        <EditableTextField
          value={row.original.ece_special_instructions ?? ''}
          onCommit={(v) =>
            updateField(row.original.id, { ece_special_instructions: v })
          }
        />
      ),
      size: 220,
    },
    {
      id: 'ece_payroll_notes',
      header: 'ECE - Payroll Notes',
      accessorKey: 'ece_payroll_notes',
      cell: ({ row }) => (
        <EditableTextField
          value={row.original.ece_payroll_notes ?? ''}
          onCommit={(v) =>
            updateField(row.original.id, { ece_payroll_notes: v })
          }
        />
      ),
      size: 220,
    },
    {
      id: 'note',
      header: 'Note',
      accessorKey: 'note',
      cell: ({ row }) => (
        <EditableTextField
          value={row.original.note ?? ''}
          onCommit={(v) => updateField(row.original.id, { note: v })}
        />
      ),
      size: 180,
    },
    { id: 'pid', header: 'Project ID', accessorKey: 'pid', size: 110 },
    {
      id: 'pname',
      header: 'Project Name',
      accessorFn: () => 'DEPARTMENT TA / UPIS',
      size: 200,
    },
    {
      id: 'start_date',
      header: 'Start Date',
      accessorKey: 'start_date',
      size: 110,
    },
    {
      id: 'end_date',
      header: 'End Date',
      accessorKey: 'end_date',
      size: 110,
    },
    {
      id: 'percentage',
      header: 'Percentage',
      accessorKey: 'percentage',
      size: 100,
    },
    {
      id: 'annual_rate',
      header: 'Annual Rate',
      accessorKey: 'annual_rate',
      size: 110,
    },
    {
      id: 'biweekly_rate',
      header: 'Biweekly Rate',
      accessorKey: 'biweekly_rate',
      size: 110,
    },
    { id: 'hr', header: 'Hourly Rate', accessorKey: 'hr', size: 100 },
    {
      id: 'target_amount',
      header: 'Target Amount',
      accessorKey: 'target_amount',
      size: 120,
    },
    { id: 'title', header: 'Working Title', accessorKey: 'title', size: 150 },
    {
      id: 'class_codes',
      header: 'Duties',
      accessorFn: (r) => formatDuties(r.class_codes),
      size: 180,
    },
    {
      id: 'fte',
      header: 'FTE',
      accessorFn: (r) => computeFte(r.hours),
      size: 80,
    },
    {
      id: 'Imported',
      header: 'Imported',
      accessorFn: () => 'YES',
      size: 100,
    },
    {
      id: 'remote',
      header: 'Remote',
      accessorFn: (r) => r.remote ?? 'No',
      size: 90,
    },
  ];
}
