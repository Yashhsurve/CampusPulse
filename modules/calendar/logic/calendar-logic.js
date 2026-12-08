/**
 * Admin Academic Calendar Pure Logic Module.
 * Handles event validation, duplicate checks, same-class/same-day exam clash
 * detection, rolling 7-day workload scoring, crunch-week detection, and
 * nearest-free-day suggestions across month/year boundaries.
 * Zero cross-module imports.
 */

import { CALENDAR_CONFIG } from '../../../shared/config.js';
import { addDaysIso, clamp, diffDaysIso, toIsoDate } from '../../../shared/utils.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const EVENT_TYPES = ['exam', 'assignment'];

/**
 * Verify YYYY-MM-DD represents an actual calendar date (rejects Feb 30, month 13, etc.).
 */
export function isValidCalendarDate(isoDate) {
  if (!ISO_DATE_RE.test(String(isoDate || ''))) return false;
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10) === isoDate;
}

/**
 * Deterministic workload weight: exam = 3, assignment = 1.
 */
export function getEventWeight(type) {
  return type === 'exam' ? CALENDAR_CONFIG.EXAM_WEIGHT : CALENDAR_CONFIG.ASSIGNMENT_WEIGHT;
}

/**
 * Validate and normalize an academic calendar event input.
 */
export function validateCalendarEventInput(
  { subjectCode = '', subjectName = '', className = '', date = '', type = 'exam' } = {},
  { todayIso = '', allowPast = true } = {}
) {
  const cleanCode = String(subjectCode).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16).toUpperCase();
  const cleanName = String(subjectName).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);
  const cleanClass = String(className).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 60);

  if (cleanCode.length < 2 || cleanName.length < 2) {
    return { ok: false, error: 'Subject code and name must be at least 2 characters.' };
  }
  if (cleanClass.length < 2) {
    return { ok: false, error: 'Class / cohort name must be at least 2 characters.' };
  }
  if (!isValidCalendarDate(date)) {
    return { ok: false, error: 'Event date must be a valid calendar date (YYYY-MM-DD).' };
  }
  if (!EVENT_TYPES.includes(type)) {
    return { ok: false, error: 'Event type must be exam or assignment.' };
  }
  if (!allowPast && isValidCalendarDate(todayIso) && diffDaysIso(todayIso, date) < 0) {
    return { ok: false, error: 'Event date cannot be in the past.' };
  }

  return {
    ok: true,
    value: {
      subjectCode: cleanCode,
      subjectName: cleanName,
      className: cleanClass,
      date,
      type,
      weight: getEventWeight(type)
    }
  };
}

/**
 * Detect exact duplicate event (same class, subjectCode, date, and type).
 */
export function findDuplicateCalendarEvent(candidate, events = [], ignoreId = null) {
  const code = String(candidate?.subjectCode || '').trim().toUpperCase();
  const cls = String(candidate?.className || '').trim().toLowerCase();
  const date = candidate?.date || '';
  const type = candidate?.type || '';

  return events.find(
    (ev) =>
      ev &&
      ev.id !== ignoreId &&
      String(ev.subjectCode || '').trim().toUpperCase() === code &&
      String(ev.className || '').trim().toLowerCase() === cls &&
      ev.date === date &&
      ev.type === type
  ) || null;
}

/**
 * Suggest the nearest free day (no exam for the same class) searching up to 60 days out.
 * Handles month and year rollovers via UTC-safe addDaysIso.
 */
export function suggestNearestFreeDay(targetEvent, allEvents = [], minDateIso = '') {
  if (!targetEvent || !isValidCalendarDate(targetEvent.date)) return '';
  const targetClass = String(targetEvent.className || '').trim().toLowerCase();
  const floorDate = isValidCalendarDate(minDateIso) ? minDateIso : targetEvent.date;

  const busyExamDates = new Set(
    allEvents
      .filter(
        (ev) =>
          ev &&
          ev.id !== targetEvent.id &&
          ev.type === 'exam' &&
          String(ev.className || '').trim().toLowerCase() === targetClass
      )
      .map((ev) => ev.date)
  );

  for (let offset = 1; offset <= 60; offset += 1) {
    const forward = addDaysIso(targetEvent.date, offset);
    if (forward && !busyExamDates.has(forward)) {
      return forward;
    }
    const backward = addDaysIso(targetEvent.date, -offset);
    if (backward && diffDaysIso(floorDate, backward) >= 0 && !busyExamDates.has(backward)) {
      return backward;
    }
  }
  return '';
}

/**
 * Detect same-class, same-day exam clashes and attach nearest free day suggestions.
 */
export function detectExamClashes(events = [], minDateIso = '') {
  const groups = new Map();

  for (const ev of events) {
    if (!ev || ev.type !== 'exam' || !isValidCalendarDate(ev.date)) continue;
    const clsKey = String(ev.className || '').trim().toLowerCase();
    const key = `${clsKey}::${ev.date}`;
    if (!groups.has(key)) {
      groups.set(key, {
        className: ev.className,
        date: ev.date,
        events: []
      });
    }
    groups.get(key).events.push(ev);
  }

  return Array.from(groups.values())
    .filter((g) => g.events.length >= 2)
    .map((g) => {
      const movable = g.events[g.events.length - 1];
      return {
        ...g,
        movableEventId: movable.id,
        suggestedDate: suggestNearestFreeDay(movable, events, minDateIso || g.date)
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Compute daily direct workload and rolling 7-day window workload [D .. D + 6].
 * Handles month and year rollover cleanly.
 */
export function computeDailyWorkloadScores(events = [], startDate = toIsoDate(), days = 30) {
  if (!isValidCalendarDate(startDate)) return [];
  const safeDays = clamp(Math.round(days) || 30, 1, 90);

  const byDate = new Map();
  for (const ev of events) {
    if (!ev || !isValidCalendarDate(ev.date)) continue;
    const weight = Number.isFinite(Number(ev.weight)) ? Number(ev.weight) : getEventWeight(ev.type);
    if (!byDate.has(ev.date)) byDate.set(ev.date, []);
    byDate.get(ev.date).push({ ...ev, weight });
  }

  const results = [];
  for (let i = 0; i < safeDays; i += 1) {
    const date = addDaysIso(startDate, i);
    const eventsOnDay = byDate.get(date) || [];
    const directScore = eventsOnDay.reduce((sum, ev) => sum + ev.weight, 0);

    let rolling7DayScore = 0;
    for (let w = 0; w < 7; w += 1) {
      const winDate = addDaysIso(date, w);
      const winEvents = byDate.get(winDate) || [];
      rolling7DayScore += winEvents.reduce((sum, ev) => sum + ev.weight, 0);
    }

    results.push({
      date,
      directScore,
      rolling7DayScore,
      eventsOnDay
    });
  }

  return results;
}

/**
 * Detect crunch-week windows where rolling 7-day workload strictly exceeds threshold.
 */
export function detectCrunchWeeks(dailyScores = [], threshold = 7) {
  const limit = Math.max(1, Number(threshold) || 7);
  return dailyScores
    .filter((d) => d.rolling7DayScore > limit)
    .map((d) => ({
      startDate: d.date,
      endDate: addDaysIso(d.date, 6),
      rolling7DayScore: d.rolling7DayScore
    }))
    .sort((a, b) => b.rolling7DayScore - a.rolling7DayScore || a.startDate.localeCompare(b.startDate));
}
