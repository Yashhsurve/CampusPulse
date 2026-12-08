/**
 * Study & Exam Planner Pure Logic Module.
 * Deterministic priority-scheduling algorithm with missed-day dynamic re-planning.
 */

import { addDaysIso, clamp, diffDaysIso } from '../../../shared/utils.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate and normalize a subject/deadline entry.
 */
export function validateSubjectInput({
  code = '',
  name = '',
  examDate = '',
  deadlineDate = '',
  difficulty = 3,
  estimatedHours = 8,
  completedHours = 0
} = {}) {
  const cleanCode = String(code).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
  const cleanName = String(name).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);

  if (cleanCode.length < 2 || cleanName.length < 2) {
    return { ok: false, error: 'Subject code and name must be at least 2 characters.' };
  }
  if (!ISO_DATE_RE.test(examDate)) {
    return { ok: false, error: 'Exam date must be in YYYY-MM-DD format.' };
  }
  if (deadlineDate && !ISO_DATE_RE.test(deadlineDate)) {
    return { ok: false, error: 'Deadline date must be in YYYY-MM-DD format.' };
  }

  const diff = clamp(Math.round(Number(difficulty) || 3), 1, 5);
  const est = Number(estimatedHours);
  const comp = Number(completedHours || 0);

  if (!Number.isFinite(est) || est < 1 || est > 200) {
    return { ok: false, error: 'Estimated study hours must be between 1 and 200.' };
  }
  if (!Number.isFinite(comp) || comp < 0 || comp > est) {
    return { ok: false, error: 'Completed hours must be between 0 and estimated hours.' };
  }

  return {
    ok: true,
    value: {
      code: cleanCode.toUpperCase(),
      name: cleanName,
      examDate,
      deadlineDate: deadlineDate || examDate,
      difficulty: diff,
      estimatedHours: Number(est.toFixed(1)),
      completedHours: Number(comp.toFixed(1))
    }
  };
}

/**
 * Compute deterministic scheduling priority for a subject on a given date.
 * Returns 0 if no hours remain or all target dates have already passed.
 */
export function computeSubjectPriority(subject, dayIso, remainingHours) {
  if (remainingHours <= 0) return 0;

  const examDays = diffDaysIso(dayIso, subject.examDate);
  const deadlineDays = subject.deadlineDate ? diffDaysIso(dayIso, subject.deadlineDate) : examDays;

  // Exclude subjects whose exam has already passed (unless a later deadline remains)
  if (examDays < 0 && deadlineDays < 0) {
    return 0;
  }

  const validTargets = [examDays, deadlineDays].filter((d) => d >= 0);
  const nearestDays = Math.min(...validTargets);
  const effectiveDays = Math.max(0.5, nearestDays);

  const urgencyWeight = 12 / effectiveDays;
  const difficultyWeight = 1 + (clamp(subject.difficulty, 1, 5) - 1) * 0.25;
  const workloadWeight = 1 + Math.min(1, remainingHours / 15);

  return Number((urgencyWeight * difficultyWeight * workloadWeight).toFixed(3));
}

/**
 * Generate a deterministic day-by-day study schedule.
 * Any date in `missedDates` yields 0 allocated hours so remaining work
 * automatically shifts into subsequent days.
 */
export function generateStudyPlan({
  subjects = [],
  dailyHours = 4,
  startDate,
  missedDates = [],
  horizonDays = 14
} = {}) {
  const safeDailyHours = clamp(Number(dailyHours) || 0, 0, 16);
  const safeHorizon = clamp(Math.round(Number(horizonDays) || 14), 1, 60);
  const missedSet = new Set(Array.isArray(missedDates) ? missedDates : []);

  const remainingMap = new Map();
  for (const s of subjects) {
    const rem = Math.max(0, Number(((s.estimatedHours || 0) - (s.completedHours || 0)).toFixed(2)));
    remainingMap.set(s.id, rem);
  }

  const days = [];
  let totalPlannedHours = 0;

  for (let offset = 0; offset < safeHorizon; offset += 1) {
    const date = addDaysIso(startDate, offset);
    if (!date) continue;

    if (missedSet.has(date)) {
      days.push({
        date,
        isMissed: true,
        totalAllocatedHours: 0,
        blocks: []
      });
      continue;
    }

    let capacity = safeDailyHours;
    const blocks = [];

    // Rank active subjects for this specific day
    const ranked = subjects
      .map((subj) => {
        const rem = remainingMap.get(subj.id) || 0;
        return {
          subj,
          rem,
          priority: computeSubjectPriority(subj, date, rem)
        };
      })
      .filter((entry) => entry.priority > 0 && entry.rem > 0)
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        const examCmp = a.subj.examDate.localeCompare(b.subj.examDate);
        if (examCmp !== 0) return examCmp;
        return a.subj.code.localeCompare(b.subj.code);
      });

    if (ranked.length > 0 && capacity > 0) {
      // First pass: cap each block to avoid single-subject starvation when multiple are active
      const perSubjectCap = ranked.length > 1 ? Math.max(1, Number((safeDailyHours * 0.6).toFixed(1))) : safeDailyHours;

      for (const entry of ranked) {
        if (capacity <= 0) break;
        const rem = remainingMap.get(entry.subj.id) || 0;
        const alloc = Number(Math.min(capacity, rem, perSubjectCap).toFixed(2));
        if (alloc > 0) {
          blocks.push({
            subjectId: entry.subj.id,
            code: entry.subj.code,
            name: entry.subj.name,
            hours: alloc,
            priority: entry.priority,
            examDate: entry.subj.examDate
          });
          remainingMap.set(entry.subj.id, Number((rem - alloc).toFixed(2)));
          capacity = Number((capacity - alloc).toFixed(2));
          totalPlannedHours = Number((totalPlannedHours + alloc).toFixed(2));
        }
      }

      // Second pass: if daily capacity remains, top up highest-priority incomplete subjects
      if (capacity > 0) {
        for (const entry of ranked) {
          if (capacity <= 0) break;
          const rem = remainingMap.get(entry.subj.id) || 0;
          if (rem <= 0) continue;
          const extra = Number(Math.min(capacity, rem).toFixed(2));
          const existingBlock = blocks.find((b) => b.subjectId === entry.subj.id);
          if (existingBlock) {
            existingBlock.hours = Number((existingBlock.hours + extra).toFixed(2));
          } else {
            blocks.push({
              subjectId: entry.subj.id,
              code: entry.subj.code,
              name: entry.subj.name,
              hours: extra,
              priority: entry.priority,
              examDate: entry.subj.examDate
            });
          }
          remainingMap.set(entry.subj.id, Number((rem - extra).toFixed(2)));
          capacity = Number((capacity - extra).toFixed(2));
          totalPlannedHours = Number((totalPlannedHours + extra).toFixed(2));
        }
      }
    }

    days.push({
      date,
      isMissed: false,
      totalAllocatedHours: Number((safeDailyHours - capacity).toFixed(2)),
      blocks
    });
  }

  const unscheduledHoursBySubject = subjects
    .map((s) => ({
      subjectId: s.id,
      code: s.code,
      name: s.name,
      unscheduledHours: remainingMap.get(s.id) || 0
    }))
    .filter((u) => u.unscheduledHours > 0);

  const totalRemainingHours = Number(
    subjects.reduce((sum, s) => sum + Math.max(0, (s.estimatedHours || 0) - (s.completedHours || 0)), 0).toFixed(2)
  );

  return {
    days,
    totalPlannedHours,
    totalRemainingHours,
    unscheduledHoursBySubject
  };
}

/**
 * Toggle a date in missedDates to trigger deterministic re-planning.
 */
export function toggleMissedDate(missedDates = [], dateIso) {
  if (!ISO_DATE_RE.test(dateIso)) return missedDates;
  const set = new Set(missedDates);
  if (set.has(dateIso)) {
    set.delete(dateIso);
  } else {
    set.add(dateIso);
  }
  return Array.from(set).sort();
}

/**
 * Log completed study hours for a subject (clamped to estimatedHours).
 */
export function logSubjectProgress(subjects = [], subjectId, deltaHours = 1) {
  return subjects.map((s) => {
    if (s.id !== subjectId) return s;
    const next = clamp(Number(((s.completedHours || 0) + deltaHours).toFixed(1)), 0, s.estimatedHours);
    return { ...s, completedHours: next };
  });
}

/**
 * Deterministically merge admin-published calendar events into student planner subjects
 * without losing student-entered subjects or completed hours.
 */
export function syncAdminPublishedEvents(subjects = [], publishedEvents = []) {
  const byCode = new Map();
  for (const ev of Array.isArray(publishedEvents) ? publishedEvents : []) {
    if (!ev || !ev.subjectCode || !ev.date) continue;
    const code = String(ev.subjectCode).trim().toUpperCase();
    if (!byCode.has(code)) {
      byCode.set(code, {
        code,
        name: ev.subjectName || code,
        examDate: '',
        deadlineDate: ''
      });
    }
    const entry = byCode.get(code);
    if (ev.type === 'exam') {
      entry.examDate = !entry.examDate || ev.date < entry.examDate ? ev.date : entry.examDate;
    } else if (ev.type === 'assignment') {
      entry.deadlineDate = !entry.deadlineDate || ev.date < entry.deadlineDate ? ev.date : entry.deadlineDate;
    }
  }

  const seenCodes = new Set();
  const nextSubjects = [];

  for (const subj of subjects) {
    const code = String(subj.code || '').trim().toUpperCase();
    const adminInfo = byCode.get(code);
    if (subj.isAdminOnly && !adminInfo) {
      continue;
    }
    seenCodes.add(code);
    if (adminInfo) {
      nextSubjects.push({
        ...subj,
        examDate: adminInfo.examDate || subj.examDate,
        deadlineDate: adminInfo.deadlineDate || subj.deadlineDate,
        publishedByAdmin: true
      });
    } else {
      nextSubjects.push({
        ...subj,
        publishedByAdmin: false
      });
    }
  }

  for (const [code, adminInfo] of byCode.entries()) {
    if (seenCodes.has(code)) continue;
    const examDate = adminInfo.examDate || adminInfo.deadlineDate;
    const deadlineDate = adminInfo.deadlineDate || adminInfo.examDate;
    nextSubjects.push({
      id: `ADM-${code}`,
      code,
      name: adminInfo.name,
      examDate,
      deadlineDate,
      difficulty: 4,
      estimatedHours: 10,
      completedHours: 0,
      publishedByAdmin: true,
      isAdminOnly: true
    });
  }

  return nextSubjects;
}
