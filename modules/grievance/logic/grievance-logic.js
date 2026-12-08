/**
 * Grievance Triage Pure Logic Module.
 * Re-exports shared deterministic grievance rules and implements queue sorting,
 * burn-down computation, local typing preview, and status lifecycle helpers.
 */

import { GRIEVANCE_STATUSES } from '../../../shared/config.js';
import {
  classifyGrievanceByRules,
  routeDepartment,
  computeSafetyRisk,
  computeRepeatCount,
  computePriorityScore,
  getSlaTargetHours,
  evaluateSla,
  enrichGrievance,
  detectHotspots
} from '../../../shared/grievance-rules.js';
import { clamp } from '../../../shared/utils.js';

export {
  GRIEVANCE_STATUSES,
  routeDepartment,
  computeSafetyRisk,
  computeRepeatCount,
  computePriorityScore,
  getSlaTargetHours,
  evaluateSla,
  enrichGrievance,
  detectHotspots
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
    value: { title: cleanTitle, description: cleanDescription, location: cleanLocation }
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

/**
 * Compute deterministic SLA burn-down progress for a grievance card bar.
 */
export function computeSlaBurndown({
  createdAt,
  slaHours,
  nowMs = Date.now(),
  status = 'Open',
  resolvedAt = null
} = {}) {
  const createdMs = Date.parse(createdAt || '');
  const hours = Number(slaHours);

  if (!Number.isFinite(createdMs) || !Number.isFinite(hours) || hours <= 0) {
    return { fractionRemaining: 0, percentRemaining: 0, state: 'invalid', label: 'SLA window unavailable' };
  }

  const totalMs = hours * 3_600_000;
  const resolvedMs = status === 'Resolved' && resolvedAt ? Date.parse(resolvedAt) : NaN;
  const effectiveNow = Number.isFinite(resolvedMs) ? resolvedMs : Number(nowMs);
  const safeNow = Number.isFinite(effectiveNow) ? effectiveNow : Date.now();
  const elapsedMs = Math.max(0, safeNow - createdMs);
  const fractionRemaining = clamp(Number(((totalMs - elapsedMs) / totalMs).toFixed(4)), 0, 1);
  const percentRemaining = Math.round(fractionRemaining * 100);

  if (status === 'Resolved') {
    return elapsedMs > totalMs
      ? { fractionRemaining: 0, percentRemaining: 0, state: 'breached', label: 'SLA 0% remaining, resolved after deadline' }
      : { fractionRemaining, percentRemaining, state: 'green', label: `SLA met with ${percentRemaining}% window remaining` };
  }

  if (elapsedMs > totalMs) {
    return { fractionRemaining: 0, percentRemaining: 0, state: 'breached', label: 'SLA 0% remaining, breached' };
  }
  if (elapsedMs === totalMs) {
    return { fractionRemaining: 0, percentRemaining: 0, state: 'at-deadline', label: 'SLA 0% remaining, at deadline' };
  }

  return {
    fractionRemaining,
    percentRemaining,
    state: percentRemaining <= 25 ? 'amber' : 'green',
    label: `SLA ${percentRemaining}% remaining`
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'this', 'that', 'have', 'been',
  'are', 'was', 'were', 'into', 'onto', 'very', 'please', 'since', 'today',
  'yesterday', 'days', 'issue', 'problem', 'campus', 'hostel', 'block', 'room',
  'floor', 'wing', 'hall', 'not', 'working', 'broken', 'help', 'needed'
]);

function extractKeywords(text) {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok));
  return new Set(tokens);
}

/**
 * Match open/in-progress grievances by meaningful keyword + location overlap.
 */
export function findSimilarOpenTickets(
  { title = '', description = '', location = '' } = {},
  existingGrievances = []
) {
  const inputKeywords = extractKeywords(`${title} ${description}`);
  const normLoc = String(location || '').trim().toLowerCase();
  if (inputKeywords.size === 0) return [];

  const matches = [];
  for (const ticket of existingGrievances) {
    if (!ticket || ticket.status === 'Resolved') continue;

    const ticketKeywords = extractKeywords(`${ticket.title || ''} ${ticket.description || ''}`);
    let overlapCount = 0;
    for (const kw of inputKeywords) {
      if (ticketKeywords.has(kw)) overlapCount += 1;
    }

    const ticketLoc = String(ticket.location || '').trim().toLowerCase();
    const sameLocation = Boolean(normLoc && ticketLoc && normLoc === ticketLoc);

    if (overlapCount >= 2 || (sameLocation && overlapCount >= 1)) {
      matches.push({ ticket, score: overlapCount * 2 + (sameLocation ? 3 : 0) });
    }
  }

  return matches.sort((a, b) => b.score - a.score).map((m) => m.ticket);
}

/**
 * Deterministic local triage preview while typing (uses shared rules, never calls AI API).
 */
export function predictLocalTriagePreview(
  { title = '', description = '', location = '' } = {},
  existingGrievances = []
) {
  const classified = classifyGrievanceByRules({ title, description, location });
  const safetyRisk = computeSafetyRisk({ category: classified.category, title, description });
  const department = routeDepartment(classified.category);
  const slaHours = getSlaTargetHours(classified.urgency, safetyRisk);
  const similarTickets = findSimilarOpenTickets({ title, description, location }, existingGrievances);

  return {
    category: classified.category,
    department,
    slaHours,
    similarCount: similarTickets.length,
    similarTickets
  };
}
