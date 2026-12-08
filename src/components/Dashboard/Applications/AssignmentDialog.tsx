'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { toast } from 'react-hot-toast';

import { afterPaint } from '@/utils/afterPaint';

import AssignView, { type AppViewHandle } from './AssignView';
import AssignViewOnly from './AssignViewOnly';

/**
 * One assignment in a dialog: read-only in 'view' mode, the editable form
 * with a "Save edits" button in 'edit' mode. Open while `assignmentId` is set.
 */
export default function AssignmentDialog({
  mode,
  assignmentId,
  onClose,
}: {
  mode: 'view' | 'edit';
  assignmentId: string | null;
  onClose: () => void;
}) {
  const editViewRef = React.useRef<AppViewHandle>(null);
  const isEdit = mode === 'edit';
  const [saving, setSaving] = React.useState(false);

  const handleSave = async () => {
    if (!editViewRef.current) return;
    const view = editViewRef.current;
    setSaving(true);
    try {
      // Let "Saving…" paint before the write sets off the table re-render.
      await afterPaint();
      await view.save();
      toast.success('Assignment saved');
    } catch (error) {
      console.error('Error saving assignment:', error);
      toast.error('Could not save the assignment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(assignmentId)}
      onClose={onClose}
      maxWidth="lg"
      PaperProps={{
        sx: {
          borderRadius: '12px',
          minWidth: { xs: '90vw', md: 900 },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          fontSize: 17,
          fontWeight: 600,
        }}
      >
        <Box sx={{ flex: 1 }}>
          {isEdit ? 'Edit assignment' : 'Assignment details'}
        </Box>
        {isEdit && (
          <Button
            variant="contained"
            size="small"
            onClick={handleSave}
            disabled={saving}
            sx={{
              mr: 1.5,
              textTransform: 'none',
              fontWeight: 600,
              fontSize: 13,
              backgroundColor: '#0021A5',
              '&:hover': { backgroundColor: '#001A85' },
            }}
          >
            {saving ? 'Saving…' : 'Save edits'}
          </Button>
        )}
        <IconButton size="small" onClick={onClose}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {assignmentId &&
          (isEdit ? (
            <AssignView ref={editViewRef} uid={assignmentId} />
          ) : (
            <AssignViewOnly uid={assignmentId} />
          ))}
      </DialogContent>
    </Dialog>
  );
}
