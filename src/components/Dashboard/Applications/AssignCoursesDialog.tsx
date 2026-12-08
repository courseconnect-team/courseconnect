'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  TextField,
} from '@mui/material';

import { flattenCourseStatuses } from '@/utils/approvalAssignments';
import { applicationDoc, createAssignment } from '@/services/assignmentService';
import { StatusPill } from '@/components/common/AdminDataTable';

import { courseStatusPill } from './courseStatus';
import { formatCourseLabel, prettyLabel } from './applicationDisplay';

/** One option in the assign dialog: the course label and its faculty status. */
interface AssignCourseOption {
  /** `${courseId} (${semester})` — parsed back apart on submit. */
  label: string;
  status: string;
}

interface AssignCoursesDialogProps {
  /** The applicant to assign courses to; null keeps the dialog closed. */
  studentUid: string | null;
  onClose: () => void;
}

export default function AssignCoursesDialog({
  studentUid,
  onClose,
}: AssignCoursesDialogProps) {
  // null until the applicant's courses have loaded, so the dialog doesn't
  // flash the "no courses" message before the fetch resolves.
  const [options, setOptions] = React.useState<AssignCourseOption[] | null>(
    null
  );
  // Selected courses, each with its own weekly hours. Hours are per-assignment
  // on the OnBase export, so two courses can't share one figure.
  const [selection, setSelection] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    setOptions(null);
    setSelection({});
    if (!studentUid) return;
    let cancelled = false;
    applicationDoc(studentUid)
      .get()
      .then((doc) => {
        if (cancelled) return;
        // Admin approval supersedes faculty: allow assigning any course the
        // applicant applied for, even if no faculty member has approved it
        // yet. Labels include the semester so admins can disambiguate the
        // same (course, instructor) appearing across multiple terms — the
        // submit handler parses the semester back out of the label.
        // Carry each course's status through so the list can say which ones a
        // professor actually approved — the bypass above means most of these
        // haven't been.
        const flat = flattenCourseStatuses(doc.data()?.courses);
        setOptions(
          flat.map((e) => ({ label: formatCourseLabel(e), status: e.status }))
        );
      })
      .catch((error) => {
        console.error('Error loading applicant courses:', error);
        if (!cancelled) onClose();
      });
    return () => {
      cancelled = true;
    };
    // onClose is a callback prop; reloading only depends on the applicant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentUid]);

  const count = Object.keys(selection).length;

  const toggleCourse = (label: string) =>
    setSelection((prev) => {
      if (label in prev) {
        const { [label]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [label]: '0' };
    });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const picked = Object.entries(selection);
    if (!studentUid || !picked.length) return;
    setSubmitting(true);

    try {
      // Assign-dialog options come back as `${courseId} (${semester})` so
      // the same (course, instructor) appearing in two terms is
      // distinguishable. Parse the suffix back out — createAssignment falls
      // through to a best-effort lookup when the label has no semester
      // (legacy entries).
      //
      // Sequential, not Promise.all: each createAssignment picks the next free
      // `${uid}-N` doc id by reading what already exists, so two running at
      // once would land on the same id and one would overwrite the other.
      for (const [label, hours] of picked) {
        const labelMatch = label.match(/^(.*) \(([^)]+)\)$/);
        await createAssignment({
          studentUid,
          courseId: labelMatch ? labelMatch[1] : label,
          semester: labelMatch ? labelMatch[2] : null,
          hours,
        });
      }
      onClose();
    } catch (error) {
      console.error('Error approving application:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(studentUid) && options !== null}
      onClose={onClose}
      PaperProps={{
        sx: {
          borderRadius: '12px',
          minWidth: 420,
          boxShadow: '0 20px 50px -12px rgba(0,0,0,0.2)',
        },
      }}
    >
      <DialogTitle sx={{ fontSize: 17, fontWeight: 600 }}>
        Assign courses
      </DialogTitle>
      <form onSubmit={handleSubmit}>
        <DialogContent>
          {options && options.length > 0 ? (
            <>
              <DialogContentText sx={{ mb: 2, fontSize: 14 }}>
                Select the courses to assign and the weekly hours for each.
                Courses no professor has approved can still be assigned — admin
                approval supersedes faculty.
              </DialogContentText>
              <FormGroup sx={{ width: '100%' }}>
                {options.map((option) => {
                  const pill = courseStatusPill(option.status);
                  const selected = option.label in selection;
                  // Already assigned: checking it again would write a second
                  // assignment doc for the same course. Existing assignments
                  // are managed from the Approved column instead.
                  const alreadyAssigned =
                    option.status.trim().toLowerCase() === 'accepted';
                  return (
                    <Box key={option.label} sx={{ mb: 0.5 }}>
                      <FormControlLabel
                        checked={selected}
                        disabled={alreadyAssigned}
                        onChange={() => toggleCourse(option.label)}
                        control={<Checkbox size="small" />}
                        label={
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>{prettyLabel(option.label)}</span>
                            <StatusPill label={pill.label} tone={pill.tone} />
                          </Box>
                        }
                        sx={{
                          '& .MuiFormControlLabel-label': { fontSize: 14 },
                        }}
                      />
                      {selected && (
                        <TextField
                          label="Hours per week"
                          type="number"
                          value={selection[option.label]}
                          onChange={(e) =>
                            setSelection((prev) => ({
                              ...prev,
                              [option.label]: e.target.value,
                            }))
                          }
                          size="small"
                          sx={{ ml: 4, mt: 0.5, mb: 1, maxWidth: 180 }}
                          inputProps={{ min: 0 }}
                        />
                      )}
                    </Box>
                  );
                })}
              </FormGroup>
            </>
          ) : (
            <DialogContentText sx={{ fontSize: 14 }}>
              This applicant has not selected any courses on their application.
            </DialogContentText>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!count || submitting}
            sx={{
              textTransform: 'none',
              backgroundColor: '#0021A5',
              '&:hover': { backgroundColor: '#001A85' },
            }}
          >
            {submitting
              ? 'Assigning…'
              : count > 1
              ? `Assign ${count} courses`
              : 'Assign'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
