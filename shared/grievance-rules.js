/**
 * Shared pure grievance rules used by grievance logic, analytics logic,
 * client fallback, and server AI fallback so no module imports another module.
 */

import { DEPARTMENT_MAP, SLA_TARGET_HOURS } from './config.js';
import { clamp } from './utils.js';

const CATEGORY_PATTERNS = [
  ['Electrical & Safety', /(spark|short circuit|wire|shock|power|outage|breaker|elevator|lift|fire|smoke|fan|light|ac\b)/],
  ['Water & Plumbing', /(water|leak|pipe|tap|drinking|cooler|flush|drain|sewage|toilet|washroom|bathroom)/],
  ['IT & Wi-Fi', /(wifi|wi-fi|internet|lan|router|network|portal|login|projector|server|bandwidth)/],
  ['Mess & Food', /(mess|food|canteen|hygiene|breakfast|lunch|dinner|roti|dal|stale|insect|spoiled)/],
  ['Academic & Labs', /(lab|equipment|oscilloscope|computer|library|exam|timetable|classroom|bench|attendance)/],
  ['Campus Security', /(security|guard|gate|theft|ragging|harass|stranger|cctv|lock|intruder|dark path)/],
  ['Hostel & Housekeeping', /(hostel|room|mattress|cupboard|cleaning|garbage|pest|mosquito|warden|laundry)/]
];

/**
 * Deterministic keyword-based grievance classification fallback.
 * @param {{ title?: string, description?: string, location?: string }} payload
 */
export function classifyGrievanceByRules({ title = '', description = '', location = '' } = {}) {
  const text = `${title} ${description} ${location}`.toLowerCase();

  let category = 'General Admin';
  for (const [label, regex] of CATEGORY_PATTERNS) {
    if (regex.test(text)) {
      category = label;
      break;
    }
  }

  let urgency = 2;
  if (/(fire|smoke|shock|spark|harass|ragging|intruder|flood|burst|injury|medical|emergency|no water|blackout|collapsed)/.test(text)) {
    urgency = 5;
  } else if (/(broken|down since|no electricity|spoiled|insect|unsafe|urgent|cannot|blocked|overflow)/.test(text)) {
    urgency = 4;
  } else if (/(slow|flicker|delay|dirty|smell|intermittent|damaged|not working)/.test(text)) {
    urgency = 3;
  } else if (/(suggestion|request|minor|paint|squeak)/.test(text)) {
    urgency = 1;
  }

  let sentiment = 'Neutral';
  if (urgency >= 4 || /(urgent|emergency|immediately|danger|unacceptable)/.test(text)) {
    sentiment = 'Urgent';
  } else if (/(days|again|still|frustrat|ignored|pathetic|worst|nobody|repeatedly)/.test(text)) {
    sentiment = 'Frustrated';
  }

  return {
    category,
    urgency,
    sentiment,
    reason: `Rule-based classification: ${category} (urgency ${urgency}/5).`,
    source: 'fallback'
  };
}

/**
 * Map grievance category to responsible campus department.
 * @param {string} category
 */
export function routeDepartment(category) {
  return DEPARTMENT_MAP[category] || 'General Administration';
}

/**
 * Compute deterministic safety risk multiplier (1..3).
 * @param {{ category?: string, title?: string, description?: string }} input
 */
export function computeSafetyRisk({ category = '', title = '', description = '' } = {}) {
  const text = `${title} ${description}`.toLowerCase();
  if (
    /(spark|short circuit|fire|smoke|shock|exposed wire|gas leak|harass|ragging|intruder|assault|dark path|streetlight out|collapsed|injury|medical)/.test(
      text
    )
  ) {
    return 3;
  }
  if (
    category === 'Campus Security' ||
    category === 'Electrical & Safety' ||
    /(contaminated|spoiled|insect|slip|flood|overflow|broken glass|ceiling fan wobble)/.test(text)
  ) {
    return 2;
  }
  return 1;
}

/**
 * Compute repeat count (1 + matching unresolved complaints in same location & category).
 * @param {object} target
 * @param {Array<object>} allGrievances
 */
export function computeRepeatCount(target, allGrievances = []) {
  const targetLoc = String(target?.location || '').trim().toLowerCase();
  const targetCat = String(target?.category || '').trim().toLowerCase();
  if (!targetLoc || !targetCat) return 1;

  let matches = 0;
  for (const item of allGrievances) {
    if (!item || (target.id && item.id === target.id)) continue;
    const sameLoc = String(item.location || '').trim().toLowerCase() === targetLoc;
    const sameCat = String(item.category || '').trim().toLowerCase() === targetCat;
    if (sameLoc && sameCat && item.status !== 'Resolved') {
      matches += 1;
    }
  }
  return 1 + matches;
}

/**
 * Compute deterministic priority score: urgency * safetyRisk * repeatCount.
 */
export function computePriorityScore({ urgency = 1, safetyRisk = 1, repeatCount = 1 } = {}) {
  const u = clamp(Math.round(Number(urgency) || 1), 1, 5);
  const s = clamp(Math.round(Number(safetyRisk) || 1), 1, 3);
  const r = Math.max(1, Math.round(Number(repeatCount) || 1));
  return u * s * r;
}

/**
 * Return SLA target hours from urgency and safety risk.
 */
export function getSlaTargetHours(urgency, safetyRisk = 1) {
  if (urgency >= 5 || safetyRisk >= 3) return SLA_TARGET_HOURS.CRITICAL;
  if (urgency === 4) return SLA_TARGET_HOURS.HIGH;
  if (urgency === 3) return SLA_TARGET_HOURS.MEDIUM;
  return SLA_TARGET_HOURS.LOW;
}

/**
 * Evaluate SLA elapsed hours, remaining hours, and breach status.
 */
export function evaluateSla(grievance, nowMs = Date.now()) {
  const createdMs = Date.parse(grievance?.createdAt || '');
  const targetHours =
    Number(grievance?.slaHours) ||
    getSlaTargetHours(grievance?.urgency || 2, grievance?.safetyRisk || 1);

  if (!Number.isFinite(createdMs)) {
    return { targetHours, elapsedHours: 0, remainingHours: targetHours, isBreached: false, slaStatus: 'On Track' };
  }

  const endMs =
    grievance.status === 'Resolved' && grievance.resolvedAt
      ? Date.parse(grievance.resolvedAt)
      : nowMs;

  const safeEndMs = Number.isFinite(endMs) ? Math.max(createdMs, endMs) : nowMs;
  const elapsedHours = Number(((safeEndMs - createdMs) / 3_600_000).toFixed(2));
  const remainingHours = Number((targetHours - elapsedHours).toFixed(2));
  const isBreached = elapsedHours > targetHours;

  let slaStatus = 'On Track';
  if (grievance.status === 'Resolved') {
    slaStatus = isBreached ? 'Breached (Resolved)' : 'Met SLA';
  } else if (isBreached) {
    slaStatus = 'SLA Breached';
  } else if (remainingHours <= SLA_TARGET_HOURS.DUE_SOON_THRESHOLD) {
    slaStatus = 'Due Soon';
  }

  return { targetHours, elapsedHours, remainingHours, isBreached, slaStatus };
}

/**
 * Enrich a grievance record with repeatCount, priorityScore, and SLA metrics.
 */
export function enrichGrievance(grievance, allGrievances = [], nowMs = Date.now()) {
  const repeatCount = computeRepeatCount(grievance, allGrievances);
  const priorityScore = computePriorityScore({
    urgency: grievance.urgency,
    safetyRisk: grievance.safetyRisk,
    repeatCount
  });
  return {
    ...grievance,
    repeatCount,
    priorityScore,
    sla: evaluateSla(grievance, nowMs)
  };
}

/**
 * Detect repeat-issue clusters grouped by location + category (2+ complaints).
 */
export function detectHotspots(enrichedGrievances = []) {
  const groups = new Map();
  for (const item of enrichedGrievances) {
    const key = `${item.location}::${item.category}`;
    if (!groups.has(key)) {
      groups.set(key, {
        location: item.location,
        category: item.category,
        department: item.department,
        totalCount: 0,
        activeCount: 0,
        breachedCount: 0,
        maxPriorityScore: 0
      });
    }
    const g = groups.get(key);
    g.totalCount += 1;
    if (item.status !== 'Resolved') g.activeCount += 1;
    if (item.sla?.isBreached && item.status !== 'Resolved') g.breachedCount += 1;
    g.maxPriorityScore = Math.max(g.maxPriorityScore, item.priorityScore || 0);
  }

  return Array.from(groups.values())
    .filter((g) => g.totalCount >= 2)
    .map((g) => ({ ...g, severity: g.activeCount >= 2 || g.breachedCount >= 1 ? 'High' : 'Watch' }))
    .sort((a, b) => b.activeCount - a.activeCount || b.maxPriorityScore - a.maxPriorityScore || b.totalCount - a.totalCount);
}
