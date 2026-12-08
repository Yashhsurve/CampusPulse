import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateAttendanceInput,
  evaluateSubjectAttendance,
  summarizeAttendance,
  updateClassAttendance
} from '../logic/attendance-logic.js';

test('validateAttendanceInput rejects invalid counts and accepts valid subject data', () => {
  assert.equal(validateAttendanceInput({ code: 'CS301', name: 'DBMS', attended: 15, conducted: 10 }).ok, false);
  assert.equal(validateAttendanceInput({ code: 'A', name: 'DBMS', attended: 5, conducted: 10 }).ok, false);

  const valid = validateAttendanceInput({ code: 'cs301', name: 'DBMS', attended: 18, conducted: 20 });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.code, 'CS301');
});

test('evaluateSubjectAttendance handles 0 conducted classes, exact 75%, safe margin, and deficit recovery', () => {
  const zero = evaluateSubjectAttendance({ code: 'CS1', name: 'New', attended: 0, conducted: 0 }, 75);
  assert.equal(zero.currentPercent, 100);
  assert.equal(zero.riskLevel, 'Safe');

  // Exact 75%: 30 / 40 => canSkip = 0, Borderline
  const exact = evaluateSubjectAttendance({ code: 'CS2', name: 'Exact', attended: 30, conducted: 40 }, 75);
  assert.equal(exact.currentPercent, 75);
  assert.equal(exact.canSkip, 0);
  assert.equal(exact.mustAttend, 0);
  assert.equal(exact.riskLevel, 'Borderline');

  // Safe margin: 36 / 40 = 90% => 36 / 0.75 - 40 = 8 classes skippable
  const safe = evaluateSubjectAttendance({ code: 'CS3', name: 'Safe', attended: 36, conducted: 40 }, 75);
  assert.equal(safe.currentPercent, 90);
  assert.equal(safe.canSkip, 8);
  assert.equal(safe.riskLevel, 'Safe');

  // Deficit: 19 / 30 = 63.33% => (0.75*30 - 19)/0.25 = 3.5 / 0.25 = 14 consecutive classes
  const deficit = evaluateSubjectAttendance({ code: 'CS4', name: 'TOC', attended: 19, conducted: 30 }, 75);
  assert.equal(deficit.currentPercent, 63.33);
  assert.equal(deficit.canSkip, 0);
  assert.equal(deficit.mustAttend, 14);
  assert.equal(deficit.riskLevel, 'Critical');
  assert.ok((19 + 14) / (30 + 14) >= 0.75);
});

test('summarizeAttendance ranks riskiest subjects first and computes overall %', () => {
  const summary = summarizeAttendance(
    [
      { id: '1', code: 'A', name: 'SafeCourse', attended: 18, conducted: 20 },
      { id: '2', code: 'B', name: 'CriticalCourse', attended: 10, conducted: 20 }
    ],
    75
  );

  assert.equal(summary.overallPercent, 70);
  assert.equal(summary.belowTargetCount, 1);
  assert.equal(summary.criticalCount, 1);
  assert.equal(summary.subjects[0].code, 'B');
});

test('updateClassAttendance updates attended and missed counts deterministically', () => {
  const initial = [{ id: '1', attended: 10, conducted: 15 }];
  const attended = updateClassAttendance(initial, '1', 'attend');
  assert.deepEqual(attended[0], { id: '1', attended: 11, conducted: 16 });

  const missed = updateClassAttendance(attended, '1', 'miss');
  assert.deepEqual(missed[0], { id: '1', attended: 11, conducted: 17 });
});
