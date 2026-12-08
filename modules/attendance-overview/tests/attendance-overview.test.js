import test from 'node:test';
import assert from 'node:assert/strict';

import { createDeterministicCohortSeed } from '../../../shared/seed.js';
import {
  evaluateCohortRecord,
  computeSubjectStats,
  getAtRiskStudents,
  computeCohortSummary,
  buildAttendanceReminderTemplate,
  sanitizeCsvCell,
  exportAtRiskCsv
} from '../logic/attendance-overview-logic.js';

test('deterministic 48-student cohort seed is identical across runs and has no names', () => {
  const run1 = createDeterministicCohortSeed();
  const run2 = createDeterministicCohortSeed();
  assert.equal(run1.length, 48);
  assert.deepEqual(run1, run2);
  assert.ok(run1.every((s) => /^23BCS10\d{2}$/.test(s.rollNumber) && !('name' in s)));

  const summary = computeCohortSummary(run1, 75);
  assert.ok(summary.studentsBelowThresholdCount > 0);
  assert.equal(summary.subjectStats.length, 5);
});

test('evaluateCohortRecord handles exact 75%, zero classes held, and invalid input', () => {
  // Exactly 75%: 24/32 -> NOT below threshold, 0 needed
  const exact = evaluateCohortRecord(24, 32, 75);
  assert.deepEqual(exact, {
    percent: 75,
    isBelowThreshold: false,
    classesToRecover: 0
  });

  // Zero classes held -> 100%, 0 needed
  const zero = evaluateCohortRecord(0, 0, 75);
  assert.deepEqual(zero, {
    percent: 100,
    isBelowThreshold: false,
    classesToRecover: 0
  });

  // Invalid inputs (negative or attended > conducted or NaN)
  assert.equal(evaluateCohortRecord(-1, 10, 75), null);
  assert.equal(evaluateCohortRecord(12, 10, 75), null);
  assert.equal(evaluateCohortRecord('abc', 10, 75), null);
});

test('computeSubjectStats & computeCohortSummary handle empty cohort and invalid records', () => {
  assert.deepEqual(computeSubjectStats([], 75), []);
  const emptySummary = computeCohortSummary([], 75);
  assert.equal(emptySummary.totalStudents, 0);
  assert.equal(emptySummary.studentsBelowThresholdCount, 0);
  assert.equal(emptySummary.cohortAveragePercent, 100);
  assert.equal(emptySummary.lowestSubject, null);

  // Mixed valid + invalid records
  const cohort = [
    {
      rollNumber: '23BCS1001',
      records: [
        { subjectCode: 'CS301', subjectName: 'DBMS', attended: 20, conducted: 40 }, // 50%
        { subjectCode: 'CS302', subjectName: 'OS', attended: 30, conducted: 40 }, // 75% exact
        { subjectCode: 'BAD', attended: 99, conducted: 10 } // invalid, ignored
      ]
    },
    {
      rollNumber: '23BCS1002',
      records: [
        { subjectCode: 'CS301', subjectName: 'DBMS', attended: 0, conducted: 0 }, // zero held
        { subjectCode: 'CS302', subjectName: 'OS', attended: 36, conducted: 40 } // 90%
      ]
    }
  ];

  const stats = computeSubjectStats(cohort, 75);
  assert.equal(stats.length, 2);
  // CS301 avg = (50 + 100)/2 = 75, CS302 avg = (75 + 90)/2 = 82.5 -> ranked lowest first
  assert.equal(stats[0].subjectCode, 'CS301');
  assert.equal(stats[0].avgPercent, 75);
  assert.equal(stats[0].belowThresholdCount, 1);
  assert.equal(stats[1].subjectCode, 'CS302');
  assert.equal(stats[1].belowThresholdCount, 0);
});

test('getAtRiskStudents filters by subject and sorts properly', () => {
  const cohort = createDeterministicCohortSeed();
  const cs304Only = getAtRiskStudents(cohort, {
    thresholdPercent: 75,
    subjectCode: 'CS304',
    sortBy: 'percent_asc'
  });

  assert.ok(cs304Only.length > 0);
  assert.ok(cs304Only.every((r) => r.subjectCode === 'CS304' && r.percent < 75));
  for (let i = 1; i < cs304Only.length; i += 1) {
    assert.ok(cs304Only[i].percent >= cs304Only[i - 1].percent);
  }
});

test('CSV export neutralizes formula injection prefixes (=, +, -, @) and quotes commas', () => {
  assert.equal(sanitizeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeCsvCell('+SUM(A1)'), "'+SUM(A1)");
  assert.equal(sanitizeCsvCell('-1+1'), "'-1+1");
  assert.equal(sanitizeCsvCell('@malicious'), "'@malicious");
  assert.equal(sanitizeCsvCell('=1+1,test'), `"'=1+1,test"`);

  const csv = exportAtRiskCsv([
    {
      rollNumber: '=23BCS1001',
      subjectCode: 'CS304',
      subjectName: 'Theory, Computation',
      attended: 15,
      conducted: 30,
      percent: 50,
      classesToRecover: 30
    }
  ]);

  assert.ok(csv.includes("'=23BCS1001"));
  assert.ok(csv.includes('"Theory, Computation"'));

  const msg = buildAttendanceReminderTemplate(
    {
      rollNumber: '23BCS1001',
      subjectCode: 'CS304',
      subjectName: 'Theory of Computation',
      attended: 15,
      conducted: 30,
      percent: 50,
      classesToRecover: 30
    },
    75
  );
  assert.ok(msg.includes('23BCS1001'));
  assert.ok(msg.includes('30 consecutive classes'));
});
