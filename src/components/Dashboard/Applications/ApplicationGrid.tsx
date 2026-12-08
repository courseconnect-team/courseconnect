'use client';

import * as React from 'react';
import { Box, Dialog, Tooltip } from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import type { ColumnDef } from '@tanstack/react-table';

import {
  applicationDoc,
  createAssignment,
  removeAssignment,
  sendDenyEmail,
} from '@/services/assignmentService';

import AppView from './AppView';
import {
  useApplicationGridData,
  type Application,
} from '@/hooks/Applications/useApplicationGridData';
import ApprovalsTooltipCard from './ApprovalsTooltipCard';
import { prettyLabel, prettyStatus, statusToTone } from './applicationDisplay';
import AssignCoursesDialog from './AssignCoursesDialog';
import ApprovedInstructorsDialog, {
  type ApplyAssignmentChange,
} from './ApprovedInstructorsDialog';
import {
  AdminDataTable,
  ConfirmDialog,
  RowActionButton,
  StatusPill,
} from '@/components/common/AdminDataTable';

// ─── component ──────────────────────────────────────────────────────────────
export default function ApplicationGrid() {
  const {
    applications: applicationData,
    setApplications: setApplicationData,
    loading: listLoading,
  } = useApplicationGridData();
  const [loading, setLoading] = React.useState(false);

  // dialog state
  const [viewOpen, setViewOpen] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [denyId, setDenyId] = React.useState<string | null>(null);
  // Applicant whose courses are being assigned; null keeps the dialog shut.
  const [assignUid, setAssignUid] = React.useState<string | null>(null);
  const [approvalsRow, setApprovalsRow] = React.useState<Application | null>(
    null
  );

  // ─── handlers ─────────────────────────────────────────────────────────────
  const handleViewOpen = (id: string) => {
    setSelectedId(id);
    setViewOpen(true);
  };
  const handleViewClose = () => setViewOpen(false);

  const handleOpenAssignmentDialog = (id: string) => setAssignUid(id);

  const handleOpenDenyDialog = (id: string) => {
    setDenyId(id);
  };

  const handleConfirmDeny = async () => {
    if (!denyId) return;
    setLoading(true);
    try {
      await applicationDoc(denyId).update({ status: 'Admin_denied' });
      setApplicationData((prev) => prev.filter((r) => r.id !== denyId));
      await sendDenyEmail(denyId);
    } catch (error) {
      console.error('Error denying application: ', error);
    } finally {
      setLoading(false);
      setDenyId(null);
    }
  };

  // Apply the approved-instructors dialog: de-assign, assign, or move the
  // student from one approving instructor to another.
  //
  // Removals run first so a reassignment never leaves the student momentarily
  // holding both courses — which would also make the new assignment's
  // returning-hire lookup trip over the one being replaced.
  const handleApplyAssignmentChange = async ({
    studentUid,
    removals,
    additions,
    hours,
  }: ApplyAssignmentChange) => {
    for (const entry of removals) {
      if (!entry.assignmentId) continue;
      await removeAssignment({
        studentUid,
        assignmentId: entry.assignmentId,
        courseId: entry.courseId,
        semester: entry.semester || null,
      });
    }
    for (const entry of additions) {
      await createAssignment({
        studentUid,
        courseId: entry.courseId,
        semester: entry.semester || null,
        hours,
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    setLoading(true);
    try {
      await applicationDoc(deleteId).delete();
      setApplicationData((prev) => prev.filter((r) => r.id !== deleteId));
    } catch (error) {
      console.error('Error deleting application:', error);
    } finally {
      setLoading(false);
      setDeleteId(null);
    }
  };

  // ─── columns ──────────────────────────────────────────────────────────────
  const adminColumns = React.useMemo<ColumnDef<Application, any>[]>(
    () => [
      {
        id: 'firstName',
        header: 'First Name',
        accessorFn: (row) => row.firstname ?? '',
        cell: ({ getValue }) => (
          <Box sx={{ fontWeight: 500, color: '#111827' }}>
            {(getValue() as string) || '—'}
          </Box>
        ),
        size: 130,
      },
      {
        id: 'lastName',
        header: 'Last Name',
        accessorFn: (row) => row.lastname ?? '',
        cell: ({ getValue }) => (
          <Box sx={{ fontWeight: 500, color: '#111827' }}>
            {(getValue() as string) || '—'}
          </Box>
        ),
        size: 130,
      },
      {
        id: 'email',
        header: 'Email',
        accessorKey: 'email',
        cell: ({ getValue }) => getValue() || '—',
        size: 220,
      },
      {
        id: 'degree',
        header: 'Degree',
        accessorKey: 'degree',
        cell: ({ getValue }) => getValue() || '—',
        size: 90,
      },
      {
        id: 'available_semesters',
        header: 'Semester(s)',
        accessorFn: (row) =>
          Array.isArray(row.available_semesters)
            ? row.available_semesters.join(', ')
            : row.available_semesters || '',
        cell: ({ getValue }) => getValue() || '—',
        size: 140,
      },
      {
        id: 'allcourses',
        header: 'All Courses',
        accessorFn: (row) => (row.allcourses || []).map(prettyLabel).join(', '),
        cell: ({ getValue }) => (getValue() as string) || '—',
        size: 220,
        meta: { maxWidth: 220 },
      },
      {
        id: 'approved_courses',
        header: 'Approved Courses',
        // Assigned course first: it is the one an admin scanning the column is
        // usually looking for. Search and CSV export read this same string.
        accessorFn: (row) =>
          [...(row.acceptedCourses || []), ...(row.courses || [])]
            .map(prettyLabel)
            .join(', '),
        cell: ({ row, getValue }) => {
          const v = getValue() as string;
          if (!v) return <span style={{ color: '#9CA3AF' }}>—</span>;
          const labels = [
            ...(row.original.acceptedCourses || []),
            ...(row.original.courses || []),
          ].map(prettyLabel);
          const [first, ...rest] = labels;
          const openDialog = (e: React.MouseEvent) => {
            e.stopPropagation();
            setApprovalsRow(row.original);
          };
          const buttonSx = {
            border: 'none',
            background: 'none',
            p: 0,
            font: 'inherit',
            cursor: 'pointer',
            textAlign: 'left' as const,
          };
          return (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                maxWidth: '100%',
              }}
            >
              <Tooltip title="View every instructor who approved this student">
                <Box
                  component="button"
                  type="button"
                  onClick={openDialog}
                  sx={{
                    ...buttonSx,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    color: '#065F46',
                    fontWeight: 500,
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  {first}
                </Box>
              </Tooltip>
              {rest.length > 0 && (
                <Tooltip
                  title={<ApprovalsTooltipCard labels={labels} />}
                  placement="bottom-start"
                  arrow
                  enterDelay={200}
                  slotProps={{
                    tooltip: {
                      sx: {
                        backgroundColor: '#FFFFFF',
                        color: '#374151',
                        p: 0,
                        maxWidth: 'none',
                        borderRadius: '12px',
                        border: '1px solid #E5E7EB',
                        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.16)',
                      },
                    },
                    arrow: { sx: { color: '#FFFFFF' } },
                  }}
                >
                  <Box
                    component="button"
                    type="button"
                    onClick={openDialog}
                    sx={{
                      ...buttonSx,
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.25,
                      fontSize: 12,
                      fontWeight: 600,
                      color: '#5B21B6',
                      backgroundColor: '#EDE9FE',
                      borderRadius: '999px',
                      pl: 1,
                      pr: 0.5,
                      py: '2px',
                      '&:hover': { backgroundColor: '#DDD6FE' },
                    }}
                  >
                    + {rest.length} more
                    <KeyboardArrowDownRoundedIcon sx={{ fontSize: 16 }} />
                  </Box>
                </Tooltip>
              )}
            </Box>
          );
        },
        size: 220,
        meta: { maxWidth: 220 },
      },
      {
        id: 'position',
        header: 'Position',
        accessorKey: 'position',
        cell: ({ getValue }) => getValue() || '—',
        size: 90,
      },
      {
        id: 'date',
        header: 'Date',
        accessorKey: 'date',
        cell: ({ getValue }) => getValue() || '—',
        size: 110,
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        cell: ({ getValue }) => {
          const raw = getValue() as string | undefined;
          return (
            <StatusPill label={prettyStatus(raw)} tone={statusToTone(raw)} />
          );
        },
        size: 150,
      },
    ],
    []
  );

  const rowActions = (row: Application) => (
    <>
      <RowActionButton
        variant="icon"
        icon={<VisibilityOutlinedIcon sx={{ fontSize: 16 }} />}
        label="View"
        onClick={() => handleViewOpen(row.id)}
      />
      <RowActionButton
        variant="icon"
        icon={<ThumbUpOutlinedIcon sx={{ fontSize: 16 }} />}
        label="Approve"
        tone="success"
        onClick={() => handleOpenAssignmentDialog(row.id)}
      />
      <RowActionButton
        variant="icon"
        icon={<ThumbDownOutlinedIcon sx={{ fontSize: 16 }} />}
        label="Deny"
        tone="danger"
        onClick={() => handleOpenDenyDialog(row.id)}
      />
      <RowActionButton
        variant="icon"
        icon={<DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />}
        label="Delete"
        tone="neutral"
        onClick={() => setDeleteId(row.id)}
      />
    </>
  );

  return (
    <Box>
      <AdminDataTable
        data={applicationData}
        columns={adminColumns}
        loading={loading || listLoading}
        getRowId={(r) => r.id}
        searchPlaceholder="Search applicants by name, email, course…"
        // Kept as 'applications-admin' so saved column settings carry over.
        tableId="applications-admin"
        exportFilename="applications.csv"
        rowActions={rowActions}
        emptyState={{
          title: 'No applications yet',
          description:
            'When students submit applications, they will appear here for review.',
        }}
        minWidth={1200}
      />

      {/* View dialog */}
      <Dialog
        open={viewOpen}
        onClose={handleViewClose}
        maxWidth="lg"
        PaperProps={{
          sx: {
            borderRadius: '12px',
            minWidth: { xs: '90vw', md: '900px' },
          },
        }}
      >
        {selectedId && (
          <AppView
            close={handleViewClose}
            handleDenyClick={(id) => {
              handleViewClose();
              handleOpenDenyDialog(String(id));
            }}
            handleOpenAssignmentDialog={(id) => {
              handleViewClose();
              handleOpenAssignmentDialog(String(id));
            }}
            uid={selectedId}
          />
        )}
      </Dialog>

      {/* Delete confirm */}
      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete application"
        description="This will permanently remove the applicant's submission. This action cannot be undone."
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={handleConfirmDelete}
        loading={loading}
      />

      {/* Deny confirm */}
      <ConfirmDialog
        open={Boolean(denyId)}
        title="Deny applicant"
        description="The applicant will be notified by email. You can approve them later if circumstances change."
        confirmLabel="Deny applicant"
        tone="danger"
        onCancel={() => setDenyId(null)}
        onConfirm={handleConfirmDeny}
        loading={loading}
      />

      {/* Approved-instructors dialog: view every approver, assign or move */}
      <ApprovedInstructorsDialog
        open={Boolean(approvalsRow)}
        studentUid={approvalsRow?.id ?? null}
        studentName={`${approvalsRow?.firstname ?? ''} ${
          approvalsRow?.lastname ?? ''
        }`.trim()}
        onClose={() => setApprovalsRow(null)}
        onApply={handleApplyAssignmentChange}
      />

      {/* Course assignment dialog */}
      <AssignCoursesDialog
        studentUid={assignUid}
        onClose={() => setAssignUid(null)}
      />
    </Box>
  );
}
