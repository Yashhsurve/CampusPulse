import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeCampusHealthScore,
  buildDailyTrendSeries,
  buildCategoryBreakdown
} from '../logic/analytics-logic.js';

const BASE_NOW = Date.parse('2026-12-08T12:00:00Z');
const hoursAgoIso = (h) => new Date(BASE_NOW - h * 3_600_000).toISOString();

test('computeCampusHealthScore returns 100 Healthy when there are no complaints', () => {
  const res = computeCampusHealthScore([], BASE_NOW);
  assert.equal(res.score, 100);
  assert.equal(res.grade, 'Healthy');
  assert.equal(res.metrics.total, 0);
});

test('computeCampusHealthScore penalizes volume, slow resolution, and hotspots deterministically', () => {
  const sample = [
    {
      id: '1',
      location: 'Nilgiri Hostel - Block A',
      category: 'Electrical & Safety',
      urgency: 5,
      safetyRisk: 3,
      slaHours: 4,
      status: 'Open',
      createdAt: hoursAgoIso(20) // breached
    },
    {
      id: '2',
      location: 'Nilgiri Hostel - Block A',
      category: 'Electrical & Safety',
      urgency: 4,
      safetyRisk: 2,
      slaHours: 12,
      status: 'Open',
      createdAt: hoursAgoIso(18) // breached + hotspot
    },
    {
      id: '3',
      location: 'Central Mess Hall',
      category: 'Mess & Food',
      urgency: 2,
      safetyRisk: 1,
      slaHours: 48,
      status: 'Resolved',
      createdAt: hoursAgoIso(40),
      resolvedAt: hoursAgoIso(10) // 30h resolution
    }
  ];

  const res = computeCampusHealthScore(sample, BASE_NOW);
  assert.equal(res.metrics.active, 2);
  assert.equal(res.metrics.breachedActive, 2);
  assert.equal(res.metrics.activeHotspots, 1);
  assert.equal(res.metrics.avgResolutionHours, 30);
  assert.ok(res.score >= 0 && res.score < 80);
  assert.equal(res.breakdown.volumePenalty, 16); // 2*4 + 2*4
  assert.equal(res.breakdown.hotspotPenalty, 10);
});

test('buildDailyTrendSeries outputs exact day window and counts opened/resolved per day', () => {
  const sample = [
    {
      id: '1',
      status: 'Open',
      createdAt: '2026-12-08T08:00:00Z'
    },
    {
      id: '2',
      status: 'Resolved',
      createdAt: '2026-12-06T09:00:00Z',
      resolvedAt: '2026-12-08T10:00:00Z'
    }
  ];

  const series = buildDailyTrendSeries(sample, BASE_NOW, 7);
  assert.equal(series.length, 7);
  const today = series[series.length - 1];
  assert.equal(today.date, '2026-12-08');
  assert.equal(today.opened, 1);
  assert.equal(today.resolved, 1);
});

test('buildCategoryBreakdown aggregates totals, active, resolved, and breached counts', () => {
  const sample = [
    {
      id: '1',
      location: 'Lib',
      category: 'IT & Wi-Fi',
      urgency: 3,
      safetyRisk: 1,
      slaHours: 24,
      status: 'Open',
      createdAt: hoursAgoIso(30)
    },
    {
      id: '2',
      location: 'Lab',
      category: 'IT & Wi-Fi',
      urgency: 2,
      safetyRisk: 1,
      slaHours: 48,
      status: 'Resolved',
      createdAt: hoursAgoIso(10),
      resolvedAt: hoursAgoIso(2)
    }
  ];

  const breakdown = buildCategoryBreakdown(sample, BASE_NOW);
  assert.equal(breakdown.length, 1);
  assert.equal(breakdown[0].category, 'IT & Wi-Fi');
  assert.equal(breakdown[0].total, 2);
  assert.equal(breakdown[0].active, 1);
  assert.equal(breakdown[0].resolved, 1);
  assert.equal(breakdown[0].breached, 1);
});
