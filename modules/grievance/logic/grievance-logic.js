/**
 * Grievance Triage Pure Logic Module.
 * Deterministic rules for validation, department routing, safety risk,
 * repeat-issue count, priority scoring (urgency * safetyRisk * repeatCount),
 * SLA timers, breach flags, admin sorting, and hotspot detection.
 */

import { clamp } from '../../../shared/utils.js';

export const GRIEVANCE_STATUSES = ['Open', 'In Progress', 'Resolved'];

const DEPARTMENT_MAP = {
  'Electrical & Safety': 'Estate & Electrical Maintenance',
  'Water & Plumbing': 'Estate & Plumbing Services',
  'Hostel & Housekeeping': 'Hostel Administration',
  'IT & Wi-Fi': 'Computer Centre & Network',
  'Mess & Food': 'Hostel Mess Committee',
  'Academic & Labs': 'Academic & Lab Operations',
  'Campus Security': 'Campus Security & Estate',
  'General Admin': 'General Administration'
};

/**
 * Validate and sanitize student grievance submission input.
 */
export function validateGrievanceInput({ title = '', description = '', location = '' } = {}) {
  const cleanTitle = String(title).replace(/[\u0000-\u001F\u007F]/g, '').trim();
  const cleanDescription = String(description).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  const cleanLocation = String(location).replace(/[\u0000-\u001F\u007F]/g, '').trim();

  if (cleanTitle.length < 4 || cleanTitle.length > 160) {
    return { ok: false, error: 'Title must be between 4 and 160 characters.' };
  }
  if (cleanDescription.length < 10 || cleanDescription.length > 1200) {
    return { ok: false, error: 'Description must be between 10 and 1200 characters.' };
  }
  if (cleanLocation.length < 2 || cleanLocation.length > 120) {
    return { ok: false, error: 'Please select or enter a valid campus location.' };
  }

  return {
    ok: true,
    value: {
      title: cleanTitle,
      description: cleanDescription,
      location: cleanLocation
    }
  };
}

/**
 * Deterministic category -> department routing.
 */
export function routeDepartment(category) {
  return DEPARTMENT_MAP[category] || 'General Administration';
}

/**
 * Deterministic safety risk multiplier (1 = routine, 2 = moderate, 3 = high safety hazard).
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
 * Compute deterministic repeat count (1 + matching active/recent complaints at same location & category).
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
    const isActive = item.status !== 'Resolved';
    if (sameLoc && sameCat && isActive) {
      matches += 1;
    }
  }
  return 1 + matches;
}

/**
 * Exact priority formula: urgency * safetyRisk * repeatCount.
 */
export function computePriorityScore({ urgency = 1, safetyRisk = 1, repeatCount = 1 } = {}) {
  const u = clamp(Math.round(Number(urgency) || 1), 1, 5);
  const s = clamp(Math.round(Number(safetyRisk) || 1), 1, 3);
  const r = Math.max(1, Math.round(Number(repeatCount) || 1));
  return u * s * r;
}

/**
 * Deterministic SLA target hours from urgency and safety risk.
 */
export function getSlaTargetHours(urgency, safetyRisk = 1) {
  if (urgency >= 5 || safetyRisk >= 3) return 4;
  if (urgency === 4) return 12;
  if (urgency === 3) return 24;
  return 48;
}

/**
 * Evaluate SLA elapsed time, remaining time, and breach status.
 */
export function evaluateSla(grievance, nowMs = Date.now()) {
  const createdMs = Date.parse(grievance?.createdAt || '');
  const targetHours = Number(grievance?.slaHours) || getSlaTargetHours(grievance?.urgency || 2, grievance?.safetyRisk || 1);

  if (!Number.isFinite(createdMs)) {
    return {
      targetHours,
      elapsedHours: 0,
      remainingHours: targetHours,
      isBreached: false,
      slaStatus: 'On Track'
    };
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
  } else if (remainingHours <= 2) {
    slaStatus = 'Due Soon';
  }

  return {
    targetHours,
    elapsedHours,
    remainingHours,
    isBreached,
    slaStatus
  };
}

/**
 * Enrich a grievance record with live repeatCount, priorityScore, and SLA metrics.
 */
export function enrichGrievance(grievance, allGrievances = [], nowMs = Date.now()) {
  const repeatCount = computeRepeatCount(grievance, allGrievances);
  const priorityScore = computePriorityScore({
    urgency: grievance.urgency,
    safetyRisk: grievance.safetyRisk,
    repeatCount
  });
  const sla = evaluateSla(grievance, nowMs);

  return {
    ...grievance,
    repeatCount,
    priorityScore,
    sla
  };
}

/**
 * Sort admin queue: active tickets before resolved; within active,
 * SLA breached first, then highest priorityScore, then oldest createdAt.
 */
export function sortAdminTriageQueue(enrichedGrievances = []) {
  return [...enrichedGrievances].sort((a, b) => {
    const aResolved = a.status === 'Resolved' ? 1 : 0;
    const bResolved = b.status === 'Resolved' ? 1 : 0;
    if (aResolved !== bResolved) return aResolved - bResolved;

    if (!aResolved) {
      const aBreach = a.sla?.isBreached ? 1 : 0;
      const bBreach = b.sla?.isBreached ? 1 : 0;
      if (aBreach !== bBreach) return bBreach - aBreach;

      if ((b.priorityScore || 0) !== (a.priorityScore || 0)) {
        return (b.priorityScore || 0) - (a.priorityScore || 0);
      }
      return Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '');
    }

    return Date.parse(b.resolvedAt || b.updatedAt || '') - Date.parse(a.resolvedAt || a.updatedAt || '');
  });
}

/**
 * Detect repeat-issue hotspots grouped by location + category (2+ complaints).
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
    const group = groups.get(key);
    group.totalCount += 1;
    if (item.status !== 'Resolved') {
      group.activeCount += 1;
    }
    if (item.sla?.isBreached && item.status !== 'Resolved') {
      group.breachedCount += 1;
    }
    group.maxPriorityScore = Math.max(group.maxPriorityScore, item.priorityScore || 0);
  }

  return Array.from(groups.values())
    .filter((g) => g.totalCount >= 2)
    .map((g) => ({
      ...g,
      severity: g.activeCount >= 2 || g.breachedCount >= 1 ? 'High' : 'Watch'
    }))
    .sort((a, b) => {
      if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
      if (b.maxPriorityScore !== a.maxPriorityScore) return b.maxPriorityScore - a.maxPriorityScore;
      return b.totalCount - a.totalCount;
    });
}

/**
 * Build a complete new grievance object from validated input + AI classification.
 */
export function createGrievanceRecord({
  id,
  input,
  aiResult,
  submittedBy = '23BCS1042',
  nowIso = new Date().toISOString()
}) {
  const category = aiResult?.category || 'General Admin';
  const urgency = clamp(Math.round(Number(aiResult?.urgency) || 2), 1, 5);
  const sentiment = aiResult?.sentiment || 'Neutral';
  const safetyRisk = computeSafetyRisk({
    category,
    title: input.title,
    description: input.description
  });
  const department = routeDepartment(category);
  const slaHours = getSlaTargetHours(urgency, safetyRisk);

  return {
    id,
    title: input.title,
    description: input.description,
    location: input.location,
    submittedBy,
    category,
    urgency,
    safetyRisk,
    sentiment,
    department,
    slaHours,
    status: 'Open',
    createdAt: nowIso,
    updatedAt: nowIso,
    resolvedAt: null,
    aiSource: aiResult?.source || 'fallback',
    aiReason: aiResult?.reason || '',
    adminNote: ''
  };
}

/**
 * Update grievance status and admin note cleanly.
 */
export function updateGrievanceStatus(grievances, id, nextStatus, adminNote = '', nowIso = new Date().toISOString()) {
  if (!GRIEVANCE_STATUSES.includes(nextStatus)) {
    return { ok: false, error: 'Invalid status value.', grievances };
  }

  const cleanNote = String(adminNote || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 300);
  let found = false;

  const updated = grievances.map((item) => {
    if (item.id !== id) return item;
    found = true;
    return {
      ...item,
      status: nextStatus,
      updatedAt: nowIso,
      resolvedAt: nextStatus === 'Resolved' ? item.resolvedAt || nowIso : null,
      adminNote: cleanNote || item.adminNote || ''
    };
  });

  if (!found) {
    return { ok: false, error: 'Grievance ticket not found.', grievances };
  }
  return { ok: true, grievances: updated };
}
