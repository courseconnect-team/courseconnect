'use client';

import * as React from 'react';
import { flattenCourseStatuses } from '@/utils/approvalAssignments';
import { applicationsSubcollection } from '@/services/assignmentService';
import { formatCourseLabel } from '@/components/Dashboard/Applications/applicationDisplay';

/** One row of the admin applications grid. */
export interface Application {
  id: string;
  additionalprompt?: string;
  available_hours?: string;
  available_semesters?: string | string[];
  courses?: string[];
  /**
   * Courses the admin already assigned. Stored 'accepted' rather than
   * 'approved', so they'd otherwise drop out of the Approved column the moment
   * a student was assigned — leaving nothing to click.
   */
  acceptedCourses?: string[];
  allcourses?: string[];
  date?: string;
  degree?: string;
  department?: string;
  email?: string;
  englishproficiency?: string;
  firstname?: string;
  lastname?: string;
  gpa?: string;
  nationality?: string;
  phonenumber?: string;
  position?: string;
  qualifications?: string;
  semesterstatus?: string;
  ufid?: string;
  status?: string;
}

/**
 * Course-assistant applications for the admin applications grid, live
 * (onSnapshot). Drops admin-denied applications only; splits each
 * application's courses into approved, accepted (already assigned) and all,
 * as formatted labels.
 *
 * `setApplications` is returned so the grid can drop rows optimistically
 * after a delete or deny.
 */
export function useApplicationGridData() {
  const [applications, setApplications] = React.useState<Application[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const unsubscribe = applicationsSubcollection().onSnapshot((snap) => {
      const data = snap.docs
        // Only outright-denied applications are hidden. Assigned students
        // stay visible however many courses they applied for, so an
        // assignment can always be found and undone from here.
        .filter((doc) => doc.data().status !== 'Admin_denied')
        .map((doc) => {
          const d = doc.data();
          const flat = flattenCourseStatuses(d.courses);
          return {
            id: doc.id,
            ...d,
            courses: flat
              .filter((e) => e.status === 'approved')
              .map(formatCourseLabel),
            acceptedCourses: flat
              .filter((e) => e.status === 'accepted')
              .map(formatCourseLabel),
            allcourses: flat.map(formatCourseLabel),
          } as Application;
        });
      setApplications(data);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  return { applications, setApplications, loading };
}
