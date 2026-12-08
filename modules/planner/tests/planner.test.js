import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateSubjectInput,
  computeSubjectPriority,
  generateStudyPlan,
  toggleMissedDate,
  logSubjectProgress,
  syncAdminPublishedEvents
} from '../logic/planner-logic.js';
import { createEventBus } from '../../../shared/event-bus.js';

test('validateSubjectInput enforces valid dates, difficulty, and hour bounds', () => {
  assert.equal(
    validateSubjectInput({
      code: 'C',
      name: 'DBMS',
      examDate: '2026-12-15',
      estimatedHours: 10
    }).ok,
    false
  );

  assert.equal(
    validateSubjectInput({
      code: 'CS301',
      name: 'Database Systems',
      examDate: '15-12-2026',
      estimatedHours: 10
    }).ok,
    false
  );

  assert.equal(
    validateSubjectInput({
      code: 'CS301',
      name: 'Database Systems',
      examDate: '2026-12-15',
      estimatedHours: 5,
      completedHours: 6
    }).ok,
    false
  );

  const valid = validateSubjectInput({
    code: 'cs301',
    name: 'Database Systems',
    examDate: '2026-12-15',
    difficulty: 4,
    estimatedHours: 10,
    completedHours: 2
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.code, 'CS301');
  assert.equal(valid.value.deadlineDate, '2026-12-15');
});

test('computeSubjectPriority excludes past exams and ranks nearer/harder exams higher', () => {
  const past = { id: '1', code: 'CS1', examDate: '2026-12-01', deadlineDate: '2026-12-01', difficulty: 5 };
  assert.equal(computeSubjectPriority(past, '2026-12-08', 5), 0);

  const urgentHard = { id: '2', code: 'CS2', examDate: '2026-12-10', deadlineDate: '2026-12-10', difficulty: 5 };
  const laterEasy = { id: '3', code: 'CS3', examDate: '2026-12-20', deadlineDate: '2026-12-20', difficulty: 2 };

  assert.ok(
    computeSubjectPriority(urgentHard, '2026-12-08', 8) >
      computeSubjectPriority(laterEasy, '2026-12-08', 8)
  );
});

test('generateStudyPlan allocates daily hours and re-plans when a day is marked missed', () => {
  const subjects = [
    {
      id: 'S1',
      code: 'CS301',
      name: 'DBMS',
      examDate: '2026-12-14',
      deadlineDate: '2026-12-12',
      difficulty: 4,
      estimatedHours: 8,
      completedHours: 0
    },
    {
      id: 'S2',
      code: 'CS302',
      name: 'OS',
      examDate: '2026-12-16',
      deadlineDate: '2026-12-15',
      difficulty: 3,
      estimatedHours: 6,
      completedHours: 0
    }
  ];

  const basePlan = generateStudyPlan({
    subjects,
    dailyHours: 4,
    startDate: '2026-12-08',
    missedDates: [],
    horizonDays: 5
  });

  assert.equal(basePlan.totalPlannedHours, 14);
  assert.equal(basePlan.unscheduledHoursBySubject.length, 0);
  assert.equal(basePlan.days[0].totalAllocatedHours, 4);

  // Mark Day 1 (2026-12-08) missed -> 0 hours on Day 1, all 14 hours still scheduled in remaining 4 days
  const missed = toggleMissedDate([], '2026-12-08');
  const replanned = generateStudyPlan({
    subjects,
    dailyHours: 4,
    startDate: '2026-12-08',
    missedDates: missed,
    horizonDays: 5
  });

  assert.equal(replanned.days[0].isMissed, true);
  assert.equal(replanned.days[0].totalAllocatedHours, 0);
  assert.equal(replanned.totalPlannedHours, 14);
  assert.equal(replanned.unscheduledHoursBySubject.length, 0);
});

test('generateStudyPlan handles 0 dailyHours and reports unscheduled hours cleanly', () => {
  const subjects = [
    {
      id: 'S1',
      code: 'CS301',
      name: 'DBMS',
      examDate: '2026-12-14',
      deadlineDate: '2026-12-14',
      difficulty: 4,
      estimatedHours: 10,
      completedHours: 2
    }
  ];

  const plan = generateStudyPlan({
    subjects,
    dailyHours: 0,
    startDate: '2026-12-08',
    horizonDays: 5
  });

  assert.equal(plan.totalPlannedHours, 0);
  assert.equal(plan.totalRemainingHours, 8);
  assert.equal(plan.unscheduledHoursBySubject[0].unscheduledHours, 8);
});

test('logSubjectProgress increments completedHours clamped to estimatedHours', () => {
  const updated = logSubjectProgress(
    [{ id: 'S1', estimatedHours: 10, completedHours: 9 }],
    'S1',
    3
  );
  assert.equal(updated[0].completedHours, 10);
});

test('planner updates and re-plans via event bus when admin publishes calendar events', () => {
  const bus = createEventBus();
  let plannerSubjects = [
    {
      id: 'SUB-1',
      code: 'CS301',
      name: 'DBMS',
      examDate: '2026-12-20',
      deadlineDate: '2026-12-18',
      difficulty: 4,
      estimatedHours: 8,
      completedHours: 2
    }
  ];

  bus.subscribe('calendar:published', ({ events }) => {
    plannerSubjects = syncAdminPublishedEvents(plannerSubjects, events);
  });

  bus.publish('calendar:published', {
    events: [
      {
        id: 'CAL-1',
        subjectCode: 'CS301',
        subjectName: 'DBMS',
        date: '2026-12-11',
        type: 'exam'
      },
      {
        id: 'CAL-2',
        subjectCode: 'CS309',
        subjectName: 'Distributed Systems',
        date: '2026-12-10',
        type: 'exam'
      }
    ]
  });

  assert.equal(plannerSubjects.length, 2);
  const cs301 = plannerSubjects.find((s) => s.code === 'CS301');
  const cs309 = plannerSubjects.find((s) => s.code === 'CS309');
  assert.equal(cs301.publishedByAdmin, true);
  assert.equal(cs301.examDate, '2026-12-11');
  assert.equal(cs301.completedHours, 2); // student progress preserved
  assert.equal(cs309.publishedByAdmin, true);
  assert.equal(cs309.examDate, '2026-12-10');

  // Re-plan puts nearest admin-published exam CS309 on Day 1
  const plan = generateStudyPlan({
    subjects: plannerSubjects,
    dailyHours: 4,
    startDate: '2026-12-08',
    horizonDays: 5
  });
  assert.ok(plan.days[0].blocks.some((b) => b.code === 'CS309'));
});
