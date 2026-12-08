/**
 * Admin Analytics Pure Logic Module.
 * Computes deterministic Campus Health Score, 7-day trend series,
 * and category/department breakdowns from grievance data.
 */

import { addDaysIso, clamp, toIsoDate } from '../../../shared/utils.js';
import { enrichGrievance, detectHotspots } from '../../grievance/logic/grievance-logic.js';

/**
 * Compute deterministic Campus Health Score (0-100) from complaint volume,
 * resolution time, and repeat-issue hotspots.
 */
export function computeCampusHealthScore(grievances = [], nowMs = Date.now()) {
  if (!Array.isArray(grievances) || grievances.length === 0) {
    return {
      score: 100,
      grade: 'Healthy',
      metrics: {
        total: 0,
        active: 0,
        resolved: 0,
        breachedActive: 0,
        avgResolutionHours: 0,
        activeHotspots: 0
      },
      breakdown: {
        volumePenalty: 0,
        resolutionTimePenalty: 0,
        hotspotPenalty: 0
      }
    };
  }

  const enriched = grievances.map((g) => enrichGrievance(g, grievances, nowMs));
  const hotspots = detectHotspots(enriched);

  const activeItems = enriched.filter((g) => g.status !== 'Resolved');
  const resolvedItems = enriched.filter((g) => g.status === 'Resolved');
  const breachedActive = activeItems.filter((g) => g.sla.isBreached).length;

  const resolutionHoursList =
    resolvedItems.length > 0
      ? resolvedItems.map((g) => g.sla.elapsedHours)
      : activeItems.map((g) => g.sla.elapsedHours);

  const avgResolutionHours =
    resolutionHoursList.length === 0
      ? 0
      : Number(
          (
            resolutionHoursList.reduce((sum, h) => sum + h, 0) / resolutionHoursList.length
          ).toFixed(1)
        );

  const highHotspots = hotspots.filter((h) => h.severity === 'High').length;
  const watchHotspots = hotspots.filter((h) => h.severity === 'Watch').length;

  const volumePenalty = Math.min(35, activeItems.length * 4 + breachedActive * 4);
  const resolutionTimePenalty =
    avgResolutionHours <= 8 ? 0 : Math.min(35, Math.round((avgResolutionHours - 8) * 1.1));
  const hotspotPenalty = Math.min(30, highHotspots * 10 + watchHotspots * 4);

  const score = clamp(Math.round(100 - volumePenalty - resolutionTimePenalty - hotspotPenalty), 0, 100);

  let grade = 'Critical';
  if (score >= 80) grade = 'Healthy';
  else if (score >= 60) grade = 'Moderate';
  else if (score >= 40) grade = 'Needs Attention';

  return {
    score,
    grade,
    metrics: {
      total: enriched.length,
      active: activeItems.length,
      resolved: resolvedItems.length,
      breachedActive,
      avgResolutionHours,
      activeHotspots: highHotspots
    },
    breakdown: {
      volumePenalty,
      resolutionTimePenalty,
      hotspotPenalty
    }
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
    map.set(date, {
      date,
      label: date.slice(5), // MM-DD
      opened: 0,
      resolved: 0
    });
  }

  for (const g of grievances) {
    const createdDay = toIsoDate(g.createdAt);
    if (map.has(createdDay)) {
      map.get(createdDay).opened += 1;
    }
    if (g.status === 'Resolved' && g.resolvedAt) {
      const resolvedDay = toIsoDate(g.resolvedAt);
      if (map.has(resolvedDay)) {
        map.get(resolvedDay).resolved += 1;
      }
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
      groups.set(cat, {
        category: cat,
        total: 0,
        active: 0,
        resolved: 0,
        breached: 0,
        prioritySum: 0
      });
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
    .sort((a, b) => {
      if (b.active !== a.active) return b.active - a.active;
      return b.total - a.total;
    });
}
