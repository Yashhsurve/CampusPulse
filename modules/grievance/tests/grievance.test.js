import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateGrievanceInput,
  routeDepartment,
  computeSafetyRisk,
  computeRepeatCount,
  computePriorityScore,
  getSlaTargetHours,
  evaluateSla,
  enrichGrievance,
  sortAdminTriageQueue,
  detectHotspots,
  createGrievanceRecord,
  updateGrievanceStatus,
  computeSlaBurndown,
  findSimilarOpenTickets,
  predictLocalTriagePreview
} from '../logic/grievance-logic.js';

const BASE_NOW = Date.parse('2026-12-08T12:00:00Z');
const hoursAgoIso = (h) => new Date(BASE_NOW - h * 3_600_000).toISOString();

test('validateGrievanceInput rejects short, oversized, or missing fields', () => {
  assert.equal(validateGrievanceInput({ title: 'No', description: 'Too short', location: 'A' }).ok, false);
  assert.equal(
    validateGrievanceInput({
      title: 'A'.repeat(161),
      description: 'Valid description text here',
      location: 'Nilgiri Hostel'
    }).ok,
    false
  );

  const valid = validateGrievanceInput({
    title: '  Broken tap in washroom \u0007 ',
    description: 'Water keeps running continuously on 3rd floor.',
    location: 'Nilgiri Hostel - Block A'
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.title, 'Broken tap in washroom');
});

test('routeDepartment maps categories deterministically with fallback', () => {
  assert.equal(routeDepartment('Electrical & Safety'), 'Estate & Electrical Maintenance');
  assert.equal(routeDepartment('IT & Wi-Fi'), 'Computer Centre & Network');
  assert.equal(routeDepartment('Unknown Category'), 'General Administration');
});

test('priority score equals urgency * safetyRisk * repeatCount', () => {
  const safetyRisk = computeSafetyRisk({
    category: 'Electrical & Safety',
    title: 'Exposed sparking wire',
    description: 'Smells like smoke near stairwell'
  });
  assert.equal(safetyRisk, 3);

  const existing = [
    {
      id: 'G1',
      location: 'Nilgiri Hostel - Block A',
      category: 'Electrical & Safety',
      status: 'Open'
    },
    {
      id: 'G2',
      location: 'Nilgiri Hostel - Block A',
      category: 'Electrical & Safety',
      status: 'Resolved' // resolved does not increment active repeat count
    }
  ];

  const repeatCount = computeRepeatCount(
    { id: 'G3', location: 'Nilgiri Hostel - Block A', category: 'Electrical & Safety' },
    existing
  );
  assert.equal(repeatCount, 2);

  const score = computePriorityScore({ urgency: 5, safetyRisk, repeatCount });
  assert.equal(score, 30);
});

test('evaluateSla detects active breaches, due soon, and resolved SLA status', () => {
  assert.equal(getSlaTargetHours(5, 3), 4);
  assert.equal(getSlaTargetHours(4, 1), 12);
  assert.equal(getSlaTargetHours(2, 1), 48);

  const breachedOpen = evaluateSla(
    { status: 'Open', slaHours: 4, createdAt: hoursAgoIso(6) },
    BASE_NOW
  );
  assert.equal(breachedOpen.isBreached, true);
  assert.equal(breachedOpen.slaStatus, 'SLA Breached');
  assert.equal(breachedOpen.remainingHours, -2);

  const dueSoon = evaluateSla(
    { status: 'In Progress', slaHours: 4, createdAt: hoursAgoIso(2.5) },
    BASE_NOW
  );
  assert.equal(dueSoon.isBreached, false);
  assert.equal(dueSoon.slaStatus, 'Due Soon');

  const resolvedOnTime = evaluateSla(
    {
      status: 'Resolved',
      slaHours: 12,
      createdAt: hoursAgoIso(10),
      resolvedAt: hoursAgoIso(2)
    },
    BASE_NOW
  );
  assert.equal(resolvedOnTime.isBreached, false);
  assert.equal(resolvedOnTime.slaStatus, 'Met SLA');
});

test('sortAdminTriageQueue orders breached active tickets first, then priorityScore, then resolved', () => {
  const raw = [
    {
      id: 'G-RES',
      location: 'Library',
      category: 'IT & Wi-Fi',
      urgency: 5,
      safetyRisk: 3,
      slaHours: 4,
      status: 'Resolved',
      createdAt: hoursAgoIso(20),
      resolvedAt: hoursAgoIso(1)
    },
    {
      id: 'G-OPEN-HIGH',
      location: 'Hostel B',
      category: 'Electrical & Safety',
      urgency: 5,
      safetyRisk: 3,
      slaHours: 4,
      status: 'Open',
      createdAt: hoursAgoIso(1) // not breached yet, score 15
    },
    {
      id: 'G-BREACHED-LOW',
      location: 'Mess',
      category: 'Mess & Food',
      urgency: 3,
      safetyRisk: 1,
      slaHours: 4,
      status: 'Open',
      createdAt: hoursAgoIso(6) // breached
    }
  ];

  const enriched = raw.map((g) => enrichGrievance(g, raw, BASE_NOW));
  const sorted = sortAdminTriageQueue(enriched);

  assert.deepEqual(
    sorted.map((g) => g.id),
    ['G-BREACHED-LOW', 'G-OPEN-HIGH', 'G-RES']
  );
});

test('detectHotspots flags recurring location + category clusters', () => {
  const raw = [
    {
      id: '1',
      location: 'Nilgiri Hostel - Block A',
      category: 'Water & Plumbing',
      department: 'Estate & Plumbing Services',
      urgency: 4,
      safetyRisk: 2,
      slaHours: 12,
      status: 'Open',
      createdAt: hoursAgoIso(14)
    },
    {
      id: '2',
      location: 'Nilgiri Hostel - Block A',
      category: 'Water & Plumbing',
      department: 'Estate & Plumbing Services',
      urgency: 3,
      safetyRisk: 2,
      slaHours: 24,
      status: 'In Progress',
      createdAt: hoursAgoIso(3)
    },
    {
      id: '3',
      location: 'Library',
      category: 'IT & Wi-Fi',
      department: 'Computer Centre & Network',
      urgency: 2,
      safetyRisk: 1,
      slaHours: 48,
      status: 'Open',
      createdAt: hoursAgoIso(2)
    }
  ];

  const enriched = raw.map((g) => enrichGrievance(g, raw, BASE_NOW));
  const hotspots = detectHotspots(enriched);

  assert.equal(hotspots.length, 1);
  assert.equal(hotspots[0].location, 'Nilgiri Hostel - Block A');
  assert.equal(hotspots[0].activeCount, 2);
  assert.equal(hotspots[0].severity, 'High');
});

test('createGrievanceRecord and updateGrievanceStatus manage lifecycle cleanly', () => {
  const created = createGrievanceRecord({
    id: 'GRV-999',
    input: {
      title: 'Dark corridor on 3rd floor',
      description: 'Corridor tube lights fused since yesterday night',
      location: 'Vindhya Hostel - Wing C'
    },
    aiResult: {
      category: 'Electrical & Safety',
      urgency: 4,
      sentiment: 'Urgent',
      source: 'fallback',
      reason: 'Lighting outage'
    },
    nowIso: hoursAgoIso(2)
  });

  assert.equal(created.department, 'Estate & Electrical Maintenance');
  assert.equal(created.status, 'Open');

  const invalidUpdate = updateGrievanceStatus([created], 'GRV-999', 'InvalidStatus');
  assert.equal(invalidUpdate.ok, false);

  const missingUpdate = updateGrievanceStatus([created], 'NOPE', 'Resolved');
  assert.equal(missingUpdate.ok, false);

  const resolved = updateGrievanceStatus([created], 'GRV-999', 'Resolved', 'Replaced 2 tube lights', hoursAgoIso(0));
  assert.equal(resolved.ok, true);
  assert.equal(resolved.grievances[0].status, 'Resolved');
  assert.ok(resolved.grievances[0].resolvedAt);
  assert.equal(resolved.grievances[0].adminNote, 'Replaced 2 tube lights');
});

test('computeSlaBurndown handles 100%, 0%, exact deadline, past deadline, and invalid inputs', () => {
  const created = '2026-12-08T08:00:00Z';
  const createdMs = Date.parse(created);

  // 100% remaining at creation (and clamped if now < created)
  const full = computeSlaBurndown({ createdAt: created, slaHours: 4, nowMs: createdMs });
  assert.equal(full.fractionRemaining, 1);
  assert.equal(full.percentRemaining, 100);
  assert.equal(full.state, 'green');
  assert.equal(full.label, 'SLA 100% remaining');

  const futureCreated = computeSlaBurndown({ createdAt: created, slaHours: 4, nowMs: createdMs - 60_000 });
  assert.equal(futureCreated.percentRemaining, 100);

  // Amber zone (25% remaining = 3h elapsed of 4h)
  const amber = computeSlaBurndown({ createdAt: created, slaHours: 4, nowMs: createdMs + 3 * 3_600_000 });
  assert.equal(amber.fractionRemaining, 0.25);
  assert.equal(amber.percentRemaining, 25);
  assert.equal(amber.state, 'amber');

  // Exactly at the deadline (4h elapsed of 4h = 0%)
  const exactDeadline = computeSlaBurndown({ createdAt: created, slaHours: 4, nowMs: createdMs + 4 * 3_600_000 });
  assert.equal(exactDeadline.fractionRemaining, 0);
  assert.equal(exactDeadline.percentRemaining, 0);
  assert.equal(exactDeadline.state, 'at-deadline');

  // Past the deadline (6h elapsed of 4h)
  const breached = computeSlaBurndown({ createdAt: created, slaHours: 4, nowMs: createdMs + 6 * 3_600_000 });
  assert.equal(breached.fractionRemaining, 0);
  assert.equal(breached.percentRemaining, 0);
  assert.equal(breached.state, 'breached');

  // Invalid date / non-positive SLA hours
  const invalidDate = computeSlaBurndown({ createdAt: 'not-a-date', slaHours: 4, nowMs: createdMs });
  assert.equal(invalidDate.state, 'invalid');
  assert.equal(invalidDate.fractionRemaining, 0);

  const zeroHours = computeSlaBurndown({ createdAt: created, slaHours: 0, nowMs: createdMs });
  assert.equal(zeroHours.state, 'invalid');
});

test('findSimilarOpenTickets handles empty input, false positives, different locations, and resolved tickets', () => {
  const sample = [
    {
      id: 'G-OPEN-1',
      title: 'Water cooler leaking near room 214',
      description: 'Drinking water tastes metallic and floor is wet.',
      location: 'Nilgiri Hostel - Block A',
      status: 'Open'
    },
    {
      id: 'G-RES-1',
      title: 'Wi-Fi router offline in library',
      description: 'Ethernet and Wi-Fi disconnected.',
      location: 'Nalanda Central Library',
      status: 'Resolved'
    }
  ];

  // Empty input -> no matches
  assert.deepEqual(findSimilarOpenTickets({ title: '', description: '', location: '' }, sample), []);

  // Stopwords only / unrelated single keyword in different location -> no false positive
  assert.deepEqual(
    findSimilarOpenTickets(
      { title: 'Broken chair near room', description: 'Chair leg loose since yesterday', location: 'Central Mess Hall' },
      sample
    ),
    []
  );

  // Single unrelated keyword at different location -> no match
  assert.deepEqual(
    findSimilarOpenTickets(
      { title: 'Water pressure low', description: 'Shower tap slow', location: 'Vindhya Hostel - Wing C' },
      sample
    ),
    []
  );

  // Different location with >=2 strong domain keyword overlaps -> matches
  const crossLocMatch = findSimilarOpenTickets(
    { title: 'Water cooler leaking on first floor', description: 'Cooler dripping onto corridor', location: 'Vindhya Hostel - Wing C' },
    sample
  );
  assert.equal(crossLocMatch.length, 1);
  assert.equal(crossLocMatch[0].id, 'G-OPEN-1');

  // Same location + 1 domain keyword -> matches
  const sameLocMatch = findSimilarOpenTickets(
    { title: 'Water tastes odd', description: 'Needs filter check', location: 'Nilgiri Hostel - Block A' },
    sample
  );
  assert.equal(sameLocMatch.length, 1);

  // Resolved ticket is ignored
  const resolvedIgnored = findSimilarOpenTickets(
    { title: 'Wi-Fi router offline', description: 'Library Wi-Fi disconnected', location: 'Nalanda Central Library' },
    sample
  );
  assert.equal(resolvedIgnored.length, 0);
});

test('predictLocalTriagePreview computes deterministic route, SLA, and similar count', () => {
  const sample = [
    {
      id: 'G-1',
      title: 'Exposed sparking junction box',
      description: 'Corridor wire sparks near stairwell',
      location: 'Nilgiri Hostel - Block A',
      status: 'Open'
    }
  ];

  const preview = predictLocalTriagePreview(
    {
      title: 'Sparking wire on 2nd floor',
      description: 'Junction box keeps sparking',
      location: 'Nilgiri Hostel - Block A'
    },
    sample
  );

  assert.equal(preview.department, 'Estate & Electrical Maintenance');
  assert.equal(preview.slaHours, 4);
  assert.equal(preview.similarCount, 1);
});
