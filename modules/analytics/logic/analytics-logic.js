/**
 * Admin Analytics Pure Logic Module.
 * Computes deterministic Campus Health Score, 7-day trend series,
 * and category breakdowns using shared rules (zero cross-module imports).
 */

import { HEALTH_SCORE_CONFIG } from '../../../shared/config.js';
import { enrichGrievance, detectHotspots } from '../../../shared/grievance-rules.js';
import { addDaysIso, clamp, toIsoDate } from '../../../shared/utils.js';

function getHealthGrade(score) {
  if (score >= HEALTH_SCORE_CONFIG.GRADE_HEALTHY) return 'Healthy';
  if (score >= HEALTH_SCORE_CONFIG.GRADE_MODERATE) return 'Moderate';
  if (score >= HEALTH_SCORE_CONFIG.GRADE_ATTENTION) return 'Needs Attention';
  return 'Critical';
}

function computePenalties({ activeCount, breachedActive, avgResolutionHours, highHotspots, watchHotspots }) {
  const volumePenalty = Math.min(
    HEALTH_SCORE_CONFIG.MAX_VOLUME_PENALTY,
    activeCount * HEALTH_SCORE_CONFIG.ACTIVE_TICKET_PENALTY +
      breachedActive * HEALTH_SCORE_CONFIG.BREACHED_TICKET_PENALTY
  );

  const excessHours = avgResolutionHours - HEALTH_SCORE_CONFIG.BASELINE_RESOLUTION_HOURS;
  const resolutionTimePenalty =
    excessHours <= 0
      ? 0
      : Math.min(
          HEALTH_SCORE_CONFIG.MAX_RESOLUTION_PENALTY,
          Math.round(excessHours * HEALTH_SCORE_CONFIG.RESOLUTION_HOUR_MULTIPLIER)
        );

  const hotspotPenalty = Math.min(
    HEALTH_SCORE_CONFIG.MAX_HOTSPOT_PENALTY,
    highHotspots * HEALTH_SCORE_CONFIG.HIGH_HOTSPOT_PENALTY +
      watchHotspots * HEALTH_SCORE_CONFIG.WATCH_HOTSPOT_PENALTY
  );

  return { volumePenalty, resolutionTimePenalty, hotspotPenalty };
}

/**
 * Compute deterministic Campus Health Score (0-100) from complaint volume,
 * resolution time, and repeat-issue hotspots.
 */
export function computeCampusHealthScore(grievances = [], nowMs = Date.now()) {
  if (!Array.isArray(grievances) || grievances.length === 0) {
    return {
      score: HEALTH_SCORE_CONFIG.MAX_SCORE,
      grade: 'Healthy',
      metrics: { total: 0, active: 0, resolved: 0, breachedActive: 0, avgResolutionHours: 0, activeHotspots: 0 },
      breakdown: { volumePenalty: 0, resolutionTimePenalty: 0, hotspotPenalty: 0 }
    };
  }

  const enriched = grievances.map((g) => enrichGrievance(g, grievances, nowMs));
  const hotspots = detectHotspots(enriched);
  const activeItems = enriched.filter((g) => g.status !== 'Resolved');
  const resolvedItems = enriched.filter((g) => g.status === 'Resolved');
  const breachedActive = activeItems.filter((g) => g.sla.isBreached).length;

  const hourSamples = (resolvedItems.length > 0 ? resolvedItems : activeItems).map((g) => g.sla.elapsedHours);
  const avgResolutionHours =
    hourSamples.length === 0
      ? 0
      : Number((hourSamples.reduce((sum, h) => sum + h, 0) / hourSamples.length).toFixed(1));

  const highHotspots = hotspots.filter((h) => h.severity === 'High').length;
  const watchHotspots = hotspots.filter((h) => h.severity === 'Watch').length;

  const breakdown = computePenalties({
    activeCount: activeItems.length,
    breachedActive,
    avgResolutionHours,
    highHotspots,
    watchHotspots
  });

  const rawScore =
    HEALTH_SCORE_CONFIG.MAX_SCORE -
    breakdown.volumePenalty -
    breakdown.resolutionTimePenalty -
    breakdown.hotspotPenalty;
  const score = clamp(Math.round(rawScore), HEALTH_SCORE_CONFIG.MIN_SCORE, HEALTH_SCORE_CONFIG.MAX_SCORE);

  return {
    score,
    grade: getHealthGrade(score),
    metrics: {
      total: enriched.length,
      active: activeItems.length,
      resolved: resolvedItems.length,
      breachedActive,
      avgResolutionHours,
      activeHotspots: highHotspots
    },
    breakdown
  };
}

/**
 * Build a daily trend series for the past `days` calendar dates ending at `nowMs`.
 */
export function buildDailyTrendSeries(grievances = [], nowMs = Date.now(), days = 7) {
  const safeDays = clamp(Math.round(days) || 7, 1, 30);
  const endDate = toIsoDate(nowMs);
  const startDate = addDaysIso(endDate, -(safeDays - 1));

  const map = new Map();
  for (let i = 0; i < safeDays; i += 1) {
    const date = addDaysIso(startDate, i);
    map.set(date, { date, label: date.slice(5), opened: 0, resolved: 0 });
  }

  for (const g of grievances) {
    const createdDay = toIsoDate(g.createdAt);
    if (map.has(createdDay)) map.get(createdDay).opened += 1;
    if (g.status === 'Resolved' && g.resolvedAt) {
      const resolvedDay = toIsoDate(g.resolvedAt);
      if (map.has(resolvedDay)) map.get(resolvedDay).resolved += 1;
    }
  }

  return Array.from(map.values());
}

/**
 * Aggregate complaint volume, active backlog, and average priority by category.
 */
export function buildCategoryBreakdown(grievances = [], nowMs = Date.now()) {
  const enriched = grievances.map((g) => enrichGrievance(g, grievances, nowMs));
  const groups = new Map();

  for (const item of enriched) {
    const cat = item.category || 'General Admin';
    if (!groups.has(cat)) {
      groups.set(cat, { category: cat, total: 0, active: 0, resolved: 0, breached: 0, prioritySum: 0 });
    }
    const g = groups.get(cat);
    g.total += 1;
    g.prioritySum += item.priorityScore || 0;
    if (item.status === 'Resolved') {
      g.resolved += 1;
    } else {
      g.active += 1;
      if (item.sla?.isBreached) g.breached += 1;
    }
  }

  return Array.from(groups.values())
    .map((g) => ({
      category: g.category,
      total: g.total,
      active: g.active,
      resolved: g.resolved,
      breached: g.breached,
      avgPriority: Number((g.prioritySum / g.total).toFixed(1))
    }))
    .sort((a, b) => b.active - a.active || b.total - a.total);
}
