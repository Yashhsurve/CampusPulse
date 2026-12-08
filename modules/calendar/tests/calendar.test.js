import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isValidCalendarDate,
  validateCalendarEventInput,
  findDuplicateCalendarEvent,
  suggestNearestFreeDay,
  detectExamClashes,
  computeDailyWorkloadScores,
  detectCrunchWeeks
} from '../logic/calendar-logic.js';

test('validateCalendarEventInput handles invalid dates, month/year bounds, and past-date checks', () => {
  assert.equal(isValidCalendarDate('2026-02-30'), false);
  assert.equal(isValidCalendarDate('2026-02-29'), false); // 2026 is not leap year
  assert.equal(isValidCalendarDate('2028-02-29'), true); // 2028 is leap year

  const invalidDate = validateCalendarEventInput({
    subjectCode: 'CS301',
    subjectName: 'DBMS',
    className: 'B.Tech CSE Sem 5',
    date: '2026-02-30',
    type: 'exam'
  });
  assert.equal(invalidDate.ok, false);

  const pastRejected = validateCalendarEventInput(
    {
      subjectCode: 'CS301',
      subjectName: 'DBMS',
      className: 'B.Tech CSE Sem 5',
      date: '2026-12-01',
      type: 'exam'
    },
    { todayIso: '2026-12-08', allowPast: false }
  );
  assert.equal(pastRejected.ok, false);

  const valid = validateCalendarEventInput(
    {
      subjectCode: 'cs301',
      subjectName: 'DBMS',
      className: 'B.Tech CSE Sem 5',
      date: '2026-12-31',
      type: 'exam'
    },
    { todayIso: '2026-12-08', allowPast: false }
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.value.weight, 3);
  assert.equal(valid.value.subjectCode, 'CS301');
});

test('findDuplicateCalendarEvent detects identical class/subject/date/type events', () => {
  const existing = [
    {
      id: 'E1',
      subjectCode: 'CS301',
      subjectName: 'DBMS',
      className: 'B.Tech CSE Sem 5',
      date: '2026-12-15',
      type: 'exam'
    }
  ];

  assert.ok(
    findDuplicateCalendarEvent(
      { subjectCode: 'cs301', className: 'b.tech cse sem 5', date: '2026-12-15', type: 'exam' },
      existing
    )
  );
  // Editing E1 itself should not flag duplicate
  assert.equal(
    findDuplicateCalendarEvent(
      { subjectCode: 'CS301', className: 'B.Tech CSE Sem 5', date: '2026-12-15', type: 'exam' },
      existing,
      'E1'
    ),
    null
  );
});

test('detectExamClashes and suggestNearestFreeDay handle month and year rollover boundaries', () => {
  const events = [
    {
      id: 'E1',
      subjectCode: 'CS301',
      subjectName: 'DBMS',
      className: 'B.Tech CSE Sem 5',
      date: '2026-12-30',
      type: 'exam'
    },
    {
      id: 'E2',
      subjectCode: 'CS302',
      subjectName: 'OS',
      className: 'B.Tech CSE Sem 5',
      date: '2026-12-30',
      type: 'exam'
    },
    {
      id: 'E3',
      subjectCode: 'CS303',
      subjectName: 'CN',
      className: 'B.Tech CSE Sem 5',
      date: '2026-12-31',
      type: 'exam'
    },
    {
      id: 'E4',
      subjectCode: 'EC201',
      subjectName: 'Signals',
      className: 'B.Tech ECE Sem 3',
      date: '2026-12-30',
      type: 'exam' // different class -> NOT a clash with CSE
    }
  ];

  const clashes = detectExamClashes(events, '2026-12-28');
  assert.equal(clashes.length, 1);
  assert.equal(clashes[0].date, '2026-12-30');
  assert.equal(clashes[0].events.length, 2);
  // Dec 31 is busy with E3, so forward rollover lands on 2027-01-01 (year rollover) or Dec 29 backward?
  // Note: suggestNearestFreeDay checks +1 (Dec 31 busy), -1 (Dec 29 free and >= Dec 28!) -> Dec 29;
  // When minDateIso is 2026-12-30, -1 is excluded so it rolls over to 2027-01-01!
  assert.equal(suggestNearestFreeDay(events[1], events, '2026-12-30'), '2027-01-01');
});

test('computeDailyWorkloadScores and detectCrunchWeeks sum rolling 7-day windows across year boundary', () => {
  const events = [
    { id: '1', subjectCode: 'CS301', className: 'CSE', date: '2026-12-30', type: 'exam', weight: 3 },
    { id: '2', subjectCode: 'CS302', className: 'CSE', date: '2027-01-01', type: 'exam', weight: 3 },
    { id: '3', subjectCode: 'CS303', className: 'CSE', date: '2027-01-03', type: 'exam', weight: 3 },
    { id: '4', subjectCode: 'CS304', className: 'CSE', date: '2027-01-04', type: 'assignment', weight: 1 }
  ];

  const scores = computeDailyWorkloadScores(events, '2026-12-29', 7);
  assert.equal(scores.length, 7);
  // 2026-12-29 rolling window covers Dec 29 .. Jan 4 -> 3 + 3 + 3 + 1 = 10
  assert.equal(scores[0].date, '2026-12-29');
  assert.equal(scores[0].rolling7DayScore, 10);

  const crunches = detectCrunchWeeks(scores, 7);
  assert.ok(crunches.length >= 1);
  assert.equal(crunches[0].rolling7DayScore, 10);
  assert.equal(crunches[0].endDate, '2027-01-04');
});
