'use client';

import * as React from 'react';
import firebase from '@/firebase/firebase_config';
import 'firebase/firestore';
import {
  deleteAssignment,
  updateAssignment,
} from '@/services/assignmentService';

/** One row of the admin assignments grid. */
export interface Assignment {
  id: string;
  approver_name?: string;
  approver_role?: string;
  approver_uid?: string;
  date?: string;
  firstName?: string;
  lastName?: string;
  year?: string;
  fte?: number;
  pname?: string;
  pid?: string;
  hr?: number;
  bwr?: number;
  name?: string;
  email?: string;
  ufid?: string;
  supervisor_ufid?: string;
  proxyUfid?: string;
  class_codes?: string;
  department?: string;
  semesters?: string[];
  hours?: number[];
  position?: string;
  degree?: string;
  start_date?: string;
  end_date?: string;
  percentage?: string;
  annual_rate?: string;
  biweekly_rate?: string;
  target_amount?: string;
  title?: string;
  remote?: string;
  requested_action?: string;
  ece_special_instructions?: string;
  ece_payroll_notes?: string;
  note?: string;
}

/** Year half of the first stored semester ("Fall 2026" → "2026"). */
function yearOf(semesters: string[] | undefined): string {
  return semesters?.[0]?.split(' ')[1] ?? '';
}

/**
 * Every assignments doc, live (onSnapshot), with the name split into first
 * and last.
 *
 * `updateField` and `remove` write to Firestore and update the local rows at
 * once, so an inline edit or delete shows without waiting for the snapshot.
 */
export function useAssignments() {
  const [assignments, setAssignments] = React.useState<Assignment[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const unsubscribe = firebase
      .firestore()
      .collection('assignments')
      .onSnapshot((snap) => {
        setAssignments(
          snap.docs.map((doc) => {
            const d = doc.data();
            const [firstName = ' ', lastName = ' '] = (d.name || '').split(' ');
            return {
              id: doc.id,
              ...d,
              firstName,
              lastName,
              year: yearOf(d.semesters),
              // Placeholders carried over from the original grid. Note `hr`
              // overrides any stored hourly rate.
              fte: 15,
              pname: 'DEPARTMENT TA/UPIS',
              pid: '000108927',
              hr: 15,
            } as Assignment;
          })
        );
        setLoading(false);
      });
    return () => unsubscribe();
  }, []);

  const updateField = React.useCallback(
    (id: string, patch: Partial<Omit<Assignment, 'id'>>): Promise<void> => {
      const write = updateAssignment(id, patch);
      write.catch(console.error);
      setAssignments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
      );
      // Returned so a caller can show when the write lands or fails.
      return write;
    },
    []
  );

  const remove = React.useCallback(async (id: string) => {
    await deleteAssignment(id);
    setAssignments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  return { assignments, loading, updateField, remove };
}
