import test from 'node:test';
import assert from 'node:assert/strict';

import { sanitizeText, validateAiRequest } from '../../api/_lib/validate.js';
import { createRateLimiter } from '../../api/_lib/rate-limit.js';
import { executeAiTask, clearAiCache, classifyGrievanceByRules } from '../../api/_lib/ai-service.js';
import { createSeedData } from '../seed.js';
import { enrichGrievance, detectHotspots } from '../grievance-rules.js';
import { loadState, saveState, resetDemoData, clearMemoryFallbackForTests } from '../storage.js';
import {
  addDaysIso,
  clamp,
  diffDaysIso,
  escapeHtml,
  formatDateTime,
  formatHoursCompact,
  generateId,
  toIsoDate
} from '../utils.js';

test('sanitizeText removes control chars and enforces length limits', () => {
  const dirty = 'Hello\u0000\u0007 World\r\nNext line';
  assert.equal(sanitizeText(dirty, 100), 'Hello World\nNext line');
  assert.equal(sanitizeText('abcdefghij', 5), 'abcde');
  assert.equal(sanitizeText(12345, 10), '');
});

test('validateAiRequest rejects invalid tasks, short inputs, and non-objects', () => {
  assert.equal(validateAiRequest(null).ok, false);
  assert.equal(validateAiRequest({ task: 'unknown', payload: {} }).ok, false);
  assert.equal(
    validateAiRequest({
      task: 'grievance_triage',
      payload: { title: 'Hi', description: 'No', location: 'Hostel' }
    }).ok,
    false
  );

  const valid = validateAiRequest({
    task: 'grievance_triage',
    payload: {
      title: 'Wi-Fi down in Block A',
      description: 'No internet connection since 8 PM.',
      location: 'Nilgiri Hostel - Block A'
    }
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data.task, 'grievance_triage');
});

test('createRateLimiter blocks requests exceeding window quota and resets after window', () => {
  let fakeNow = 10_000;
  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 3,
    nowFn: () => fakeNow
  });

  assert.equal(limiter.check('1.2.3.4').allowed, true);
  assert.equal(limiter.check('1.2.3.4').allowed, true);
  assert.equal(limiter.check('1.2.3.4').allowed, true);
  const blocked = limiter.check('1.2.3.4');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // Different IP remains allowed
  assert.equal(limiter.check('5.6.7.8').allowed, true);

  // Advance clock past window
  fakeNow += 60_001;
  assert.equal(limiter.check('1.2.3.4').allowed, true);
});

test('ai-service uses deterministic fallback when key is missing and caches result', async () => {
  clearAiCache();
  const res1 = await executeAiTask(
    'grievance_triage',
    {
      title: 'Sparking wire in corridor',
      description: 'Electrical spark near room 104',
      location: 'Nilgiri Hostel - Block A'
    },
    { apiKey: '' }
  );

  assert.equal(res1.source, 'fallback');
  assert.equal(res1.category, 'Electrical & Safety');
  assert.equal(res1.urgency, 5);
  assert.equal(res1.cached, false);

  const res2 = await executeAiTask(
    'grievance_triage',
    {
      title: 'Sparking wire in corridor',
      description: 'Electrical spark near room 104',
      location: 'Nilgiri Hostel - Block A'
    },
    { apiKey: '' }
  );
  assert.equal(res2.cached, true);
});

test('ai-service falls back cleanly when Gemini HTTP call fails', async () => {
  clearAiCache();
  const failingFetch = async () => ({ ok: false, status: 503 });
  const res = await executeAiTask(
    'grievance_triage',
    {
      title: 'Stale food in mess',
      description: 'Breakfast idli tasted spoiled today morning',
      location: 'Central Mess Hall'
    },
    { apiKey: 'test-key-123', fetchFn: failingFetch }
  );

  assert.equal(res.source, 'fallback');
  assert.equal(res.category, 'Mess & Food');
});

test('classifyGrievanceByRules handles diverse campus categories', () => {
  assert.equal(
    classifyGrievanceByRules({ title: 'Water pipe burst', description: 'Flooding in bathroom' }).category,
    'Water & Plumbing'
  );
  assert.equal(
    classifyGrievanceByRules({ title: 'Wi-Fi router offline', description: 'Cannot connect to LAN' }).category,
    'IT & Wi-Fi'
  );
});

test('storage persists and resets demo data cleanly', () => {
  clearMemoryFallbackForTests();
  const initial = loadState(Date.UTC(2026, 11, 8, 6, 0, 0));
  assert.ok(initial.grievances.length >= 6);
  assert.ok(initial.planner.subjects.length >= 4);

  initial.grievances = [];
  saveState(initial);
  assert.equal(loadState().grievances.length, 0);

  const reset = resetDemoData(Date.UTC(2026, 11, 8, 6, 0, 0));
  assert.ok(reset.grievances.length >= 6);
});

test('escapeHtml neutralizes &, <, >, ", \', backtick, nullish, numbers, and attribute breakouts', () => {
  assert.equal(escapeHtml('&<>"\'`'), '&amp;&lt;&gt;&quot;&#39;&#96;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(0), '0');
  assert.equal(escapeHtml(42), '42');

  const payload = '" onmouseover="alert(1)';
  const attr = `value="${escapeHtml(payload)}"`;
  assert.equal(attr, 'value="&quot; onmouseover=&quot;alert(1)"');
  assert.equal(attr.split('"').length - 1, 2); // only the outer opening & closing quotes remain
});

test('shared utility helpers clamp, generate IDs, and handle valid/invalid dates and durations', () => {
  assert.equal(clamp(NaN, 1, 5), 1);
  assert.equal(clamp(10, 1, 5), 5);
  assert.equal(clamp(-2, 1, 5), 1);
  assert.match(generateId('GRV'), /^GRV-[A-Z0-9]+$/);

  assert.equal(toIsoDate('invalid-date'), '');
  assert.equal(toIsoDate(new Date(2026, 11, 8)), '2026-12-08');
  assert.equal(addDaysIso('bad', 5), '');
  assert.equal(addDaysIso('2026-12-08', 5), '2026-12-13');
  assert.equal(diffDaysIso('bad', '2026-12-13'), 0);
  assert.equal(diffDaysIso('2026-12-08', '2026-12-13'), 5);

  assert.equal(formatHoursCompact(0.5), '30m');
  assert.equal(formatHoursCompact(4), '4h');
  assert.equal(formatHoursCompact(24), '1d');
  assert.equal(formatHoursCompact(26.5), '1d 2h');
  assert.equal(formatDateTime('not-a-date'), 'Unknown');
  assert.notEqual(formatDateTime('2026-12-08T10:30:00Z'), 'Unknown');

  const seed = createSeedData(Date.UTC(2026, 11, 8, 6, 0, 0));
  assert.equal(seed.profile.rollNumber, '23BCS1042');

  const nowMs = Date.UTC(2026, 11, 8, 6, 0, 0);
  const enriched = seed.grievances.map((g) => enrichGrievance(g, seed.grievances, nowMs));
  const hotspots = detectHotspots(enriched);
  assert.ok(hotspots.some((h) => h.activeCount >= 3 && h.location === 'Nilgiri Hostel - Block A' && h.category === 'IT & Wi-Fi'));
});
