import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SUPERVISOR_CHANGE_NOTE,
  priorCourseStatusFor,
  requestedActionFor,
  revertedCourseStatus,
  semesterBucketFor,
  supervisorChangeNote,
  wasCourseAccepted,
} from '../../src/utils/assignmentRules';

const wongFall25 = {
  class_codes: 'EEL3135 : Wong,Tan Foon',
  semesters: ['Fall 2025'],
};
const smithFall25 = {
  class_codes: 'EEL4744 : Smith,Jane',
  semesters: ['Fall 2025'],
};
const smithSpring25 = {
  class_codes: 'EEL4744 : Smith,Jane',
  semesters: ['Spring 2025'],
};

test('no earlier semester: no note', () => {
  assert.equal(
    supervisorChangeNote('EEL3135 : Wong,Tan Foon', ['Spring 2026'], []),
    ''
  );
  // Same-semester assignment is not "earlier".
  const sameTerm = { ...smithFall25, semesters: ['Spring 2026'] };
  assert.equal(
    supervisorChangeNote(
      'EEL3135 : Wong,Tan Foon',
      ['Spring 2026'],
      [sameTerm]
    ),
    ''
  );
});

test('different supervisor in the latest earlier semester: Supervisor Change', () => {
  assert.equal(
    supervisorChangeNote('EEL4744 : Smith,Jane', ['Spring 2026'], [wongFall25]),
    SUPERVISOR_CHANGE_NOTE
  );
});

test('same supervisor, different course: no note', () => {
  assert.equal(
    supervisorChangeNote(
      'EEL3000 : Wong, Tan Foon',
      ['Spring 2026'],
      [wongFall25]
    ),
    ''
  );
});

test('only the latest earlier semester counts, not older ones', () => {
  // Worked for Smith in Spring 2025, Wong in Fall 2025; now Smith again.
  assert.equal(
    supervisorChangeNote(
      'EEL4744 : Smith,Jane',
      ['Spring 2026'],
      [smithSpring25, wongFall25]
    ),
    SUPERVISOR_CHANGE_NOTE
  );
  // Now Wong: matches Fall 2025 even though Spring 2025 was Smith.
  assert.equal(
    supervisorChangeNote(
      'EEL3135 : Wong,Tan Foon',
      ['Spring 2026'],
      [smithSpring25, wongFall25]
    ),
    ''
  );
});

test('order of prior docs does not matter (not counter-based)', () => {
  assert.equal(
    supervisorChangeNote(
      'EEL3135 : Wong,Tan Foon',
      ['Spring 2026'],
      [wongFall25, smithSpring25]
    ),
    ''
  );
});

test('later semesters are ignored when backfilling an older term', () => {
  const wongFall26 = { ...wongFall25, semesters: ['Fall 2026'] };
  assert.equal(
    supervisorChangeNote(
      'EEL4744 : Smith,Jane',
      ['Spring 2026'],
      [smithSpring25, wongFall26]
    ),
    ''
  );
});

test('two courses in the latest earlier semester: staying with either is no change', () => {
  assert.equal(
    supervisorChangeNote(
      'EEL4744 : Smith,Jane',
      ['Spring 2026'],
      [wongFall25, smithFall25]
    ),
    ''
  );
});

test('uncomparable keys produce no note rather than a guess', () => {
  const legacy = { class_codes: '12345', semesters: ['Fall 2025'] };
  assert.equal(
    supervisorChangeNote('EEL4744 : Smith,Jane', ['Spring 2026'], [legacy]),
    ''
  );
  assert.equal(
    supervisorChangeNote('12345', ['Spring 2026'], [wongFall25]),
    ''
  );
  assert.equal(
    supervisorChangeNote('EEL4744 : Smith,Jane', [], [wongFall25]),
    ''
  );
});

// ─── requested action ───────────────────────────────────────────────────────

test('REAPPOINT when any earlier semester was worked', () => {
  assert.equal(requestedActionFor(['Spring 2026'], [wongFall25]), 'REAPPOINT');
  // Not just the immediately previous term.
  assert.equal(
    requestedActionFor(['Spring 2026'], [smithSpring25]),
    'REAPPOINT'
  );
});

test('NEW HIRE for no earlier semester, same term, or later terms only', () => {
  assert.equal(requestedActionFor(['Spring 2026'], []), 'NEW HIRE');
  assert.equal(
    requestedActionFor(['Fall 2025'], [{ ...smithFall25 }]),
    'NEW HIRE'
  );
  assert.equal(requestedActionFor(['Spring 2025'], [wongFall25]), 'NEW HIRE');
});

test('NEW HIRE when the new semester is unreadable', () => {
  assert.equal(requestedActionFor(undefined, [wongFall25]), 'NEW HIRE');
  assert.equal(requestedActionFor('TBD', [wongFall25]), 'NEW HIRE');
});

// ─── course status bookkeeping ──────────────────────────────────────────────

const courses = {
  'Fall 2025': { 'EEL3135 : Wong,Tan Foon': 'approved' },
  'Spring 2026': {
    'EEL3135 : Wong,Tan Foon': 'accepted',
    'EEL4744 : Smith,Jane': 'applied',
  },
};

test('semester bucket: passed through, else first bucket holding the course', () => {
  assert.equal(
    semesterBucketFor(courses, 'EEL4744 : Smith,Jane', 'Fall 2026'),
    'Fall 2026'
  );
  assert.equal(
    semesterBucketFor(courses, 'EEL4744 : Smith,Jane', null),
    'Spring 2026'
  );
  assert.equal(semesterBucketFor(courses, 'NOPE', null), null);
  assert.equal(semesterBucketFor(undefined, 'NOPE', null), null);
});

test('prior course status is read from the matching semester', () => {
  assert.equal(
    priorCourseStatusFor(courses, 'EEL4744 : Smith,Jane', 'Spring 2026'),
    'applied'
  );
  assert.equal(
    priorCourseStatusFor(courses, 'eel3135:Wong,Tan Foon', 'Fall 2025'),
    'approved'
  );
  assert.equal(priorCourseStatusFor({}, 'X', null), 'approved');
});

test('only an accepted slot is reverted', () => {
  assert.equal(
    wasCourseAccepted(courses, 'EEL3135 : Wong,Tan Foon', 'Spring 2026'),
    true
  );
  assert.equal(
    wasCourseAccepted(courses, 'EEL3135 : Wong,Tan Foon', 'Fall 2025'),
    false
  );
});

test('reverted status falls back to approved', () => {
  assert.equal(revertedCourseStatus('applied'), 'applied');
  assert.equal(revertedCourseStatus('accepted'), 'approved');
  assert.equal(revertedCourseStatus(undefined), 'approved');
});
