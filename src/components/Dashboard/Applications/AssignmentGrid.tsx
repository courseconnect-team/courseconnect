'use client';

import * as React from 'react';
import { Box, IconButton, MenuItem, Select, Tooltip } from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import TableViewOutlinedIcon from '@mui/icons-material/TableViewOutlined';

import {
  AdminDataTable,
  ConfirmDialog,
  RowActionButton,
} from '@/components/common/AdminDataTable';
import {
  useAssignments,
  type Assignment,
} from '@/hooks/Applications/useAssignments';
import { useSupervisorEnrichment } from '@/hooks/Applications/useSupervisorEnrichment';
import { useSemesterFilter } from '@/hooks/useSemesterFilter';
import { sendAssignmentEmail } from '@/services/assignmentService';
import {
  collectSemesterWarnings,
  type SemesterWarning,
} from '@/utils/onbaseExport';
import { downloadOnBaseCsv, downloadOnBaseXlsx } from '@/utils/onbaseDownload';
import { semesterFilenameSlug } from '@/utils/semesterFilter';

import AssignmentDialog from './AssignmentDialog';
import SemesterWarningBanner from './SemesterWarningBanner';
import {
  DEFAULT_HIDDEN,
  buildAssignmentColumns,
  type AssignmentRow,
} from './assignmentColumns';

export default function AssignmentGrid() {
  const {
    assignments,
    loading: listLoading,
    updateField,
    remove,
  } = useAssignments();
  const enrichedAssignments = useSupervisorEnrichment(assignments);

  // Applied to the data handed to the table, so the grid and both export
  // buttons always agree on which rows are in scope — an export can't include
  // a semester the admin has filtered out.
  const {
    semesterFilter,
    setSemesterFilter,
    semesterOptions,
    filteredRows: visibleAssignments,
  } = useSemesterFilter(enrichedAssignments);

  const [loading, setLoading] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [viewId, setViewId] = React.useState<string | null>(null);
  const [editId, setEditId] = React.useState<string | null>(null);
  const [emailRow, setEmailRow] = React.useState<Assignment | null>(null);
  const [emailSending, setEmailSending] = React.useState(false);
  const [semesterWarnings, setSemesterWarnings] = React.useState<
    SemesterWarning[]
  >([]);

  const columns = React.useMemo(
    () => buildAssignmentColumns(updateField),
    [updateField]
  );

  // ─── OnBase export ────────────────────────────────────────────────────────
  // Filenames carry the semester so a file sitting in Downloads is still
  // identifiable as "the Fall 2026 batch".
  const exportBasename = `onbase-assignments-${semesterFilenameSlug(
    semesterFilter
  )}`;

  const reportSemesterWarnings = (rows: AssignmentRow[]) => {
    const warnings = collectSemesterWarnings(rows);
    if (warnings.length) {
      console.warn(
        `[OnBase export] ${warnings.length} row(s) have an unparseable semester; ` +
          'Semester/Year left blank rather than guessed:',
        warnings
      );
    }
    setSemesterWarnings(warnings);
  };

  const handleExportOnBaseExcel = () => {
    reportSemesterWarnings(visibleAssignments);
    downloadOnBaseXlsx(visibleAssignments, exportBasename);
  };

  // Overrides AdminDataTable's default CSV export, which builds its header from
  // whichever columns happen to be visible. Receives the search/filter result
  // so the search box narrows the file too, on top of the semester filter.
  const handleExportOnBaseCsv = (rows: AssignmentRow[]) => {
    reportSemesterWarnings(rows);
    downloadOnBaseCsv(rows, exportBasename);
  };

  // ─── row actions ──────────────────────────────────────────────────────────
  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    setLoading(true);
    try {
      await remove(deleteId);
    } catch (error) {
      console.error('Error deleting assignment:', error);
    } finally {
      setLoading(false);
      setDeleteId(null);
    }
  };

  const handleConfirmEmail = async () => {
    if (!emailRow) return;
    setEmailSending(true);
    try {
      await sendAssignmentEmail(emailRow);
    } catch (err) {
      console.error('Failed to send assignment email:', err);
    } finally {
      setEmailSending(false);
      setEmailRow(null);
    }
  };

  return (
    <Box>
      <SemesterWarningBanner warnings={semesterWarnings} />
      <AdminDataTable
        data={visibleAssignments}
        columns={columns}
        loading={loading || listLoading}
        getRowId={(r) => r.id}
        searchPlaceholder="Search assignments by name, UFID, course…"
        tableId="assignments"
        defaultColumnVisibility={DEFAULT_HIDDEN}
        initialSorting={[{ id: 'date', desc: true }]}
        exportFilename={`${exportBasename}.csv`}
        onExport={handleExportOnBaseCsv}
        toolbarLeft={
          <Select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value as string)}
            size="small"
            displayEmpty
            aria-label="Filter by semester"
            sx={{
              minWidth: 190,
              fontSize: 13,
              backgroundColor: '#FFFFFF',
              '& .MuiOutlinedInput-notchedOutline': { borderColor: '#E5E7EB' },
              '&:hover .MuiOutlinedInput-notchedOutline': {
                borderColor: '#D1D5DB',
              },
              '& .MuiSelect-select': { py: '7px' },
            }}
          >
            {semesterOptions.map((opt) => (
              <MenuItem key={opt.value} value={opt.value} sx={{ fontSize: 13 }}>
                {opt.label}
                <Box component="span" sx={{ ml: 1, color: '#9CA3AF' }}>
                  ({opt.count})
                </Box>
              </MenuItem>
            ))}
          </Select>
        }
        toolbarRight={
          <Tooltip title="Export OnBase import file (.xlsx)">
            <IconButton
              size="small"
              onClick={handleExportOnBaseExcel}
              sx={{
                border: '1px solid #E5E7EB',
                borderRadius: '8px',
                color: '#6B7280',
                '&:hover': { backgroundColor: '#F9FAFB' },
              }}
              aria-label="Export OnBase import file"
            >
              <TableViewOutlinedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        }
        rowActions={(row) => (
          <>
            <RowActionButton
              variant="icon"
              icon={<VisibilityOutlinedIcon sx={{ fontSize: 16 }} />}
              label="View"
              onClick={() => setViewId(row.id)}
            />
            <RowActionButton
              variant="icon"
              icon={<EditOutlinedIcon sx={{ fontSize: 16 }} />}
              label="Edit"
              onClick={() => setEditId(row.id)}
            />
            <RowActionButton
              variant="icon"
              icon={<EmailOutlinedIcon sx={{ fontSize: 16 }} />}
              label="Send notification email"
              onClick={() =>
                setEmailRow(assignments.find((a) => a.id === row.id) ?? null)
              }
            />
            <RowActionButton
              variant="icon"
              icon={<DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />}
              label="Delete"
              onClick={() => setDeleteId(row.id)}
            />
          </>
        )}
        emptyState={{
          title: 'No assignments yet',
          description:
            'Approved applicants with assigned courses will appear here.',
        }}
        minWidth={1300}
      />

      <AssignmentDialog
        mode="view"
        assignmentId={viewId}
        onClose={() => setViewId(null)}
      />
      <AssignmentDialog
        mode="edit"
        assignmentId={editId}
        onClose={() => setEditId(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete assignment"
        description="This removes the assignment record. The applicant's underlying application is unaffected."
        confirmLabel="Delete assignment"
        onCancel={() => setDeleteId(null)}
        onConfirm={handleConfirmDelete}
        loading={loading}
      />

      <ConfirmDialog
        open={Boolean(emailRow)}
        title="Send notification email"
        description={
          emailRow
            ? `Send the assignment notification email to ${
                emailRow.name ?? emailRow.email ?? 'this student'
              }?`
            : ''
        }
        confirmLabel="Send email"
        onCancel={() => setEmailRow(null)}
        onConfirm={handleConfirmEmail}
        loading={emailSending}
      />
    </Box>
  );
}
