import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { SECURITY_CSP } from '../config.js';
import { createAppServer } from '../../dev-server.js';

test('vercel.json Content-Security-Policy matches shared SECURITY_CSP exactly', () => {
  const vercelRaw = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
  const vercelCfg = JSON.parse(vercelRaw);
  const rootHeaders = vercelCfg.headers.find((h) => h.source === '/(.*)');
  assert.ok(rootHeaders, 'Expected /(.*) header rule in vercel.json');

  const cspEntry = rootHeaders.headers.find((h) => h.key === 'Content-Security-Policy');
  assert.ok(cspEntry, 'Expected Content-Security-Policy in vercel.json');
  assert.equal(cspEntry.value, SECURITY_CSP);
});

test('dev server integration smoke test: static assets, CSP, /api/health, and /api/ai status codes', async () => {
  const server = createAppServer({ loadEnv: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. GET / returns 200 with exact CSP header
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('content-security-policy'), SECURITY_CSP);
    const html = await homeRes.text();

    // 2. Every local script, stylesheet, image, and icon path in index.html returns 200
    const localRefs = [];
    const attrRegex = /(?:src|href)=["']([^"']+)["']/g;
    let m;
    while ((m = attrRegex.exec(html)) !== null) {
      const ref = m[1];
      if (!ref || ref.startsWith('http://') || ref.startsWith('https://') || ref.startsWith('#')) {
        continue;
      }
      localRefs.push(ref.replace(/^\.\//, '/'));
    }

    assert.ok(localRefs.length >= 5, `Expected >=5 local asset references in index.html, found ${localRefs.length}`);
    for (const refPath of localRefs) {
      const assetRes = await fetch(`${baseUrl}${refPath}`);
      assert.equal(assetRes.status, 200, `Expected 200 for local asset ${refPath}`);
    }

    // 3. GET /api/health returns 200 with expected structure
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.ok(['gemini', 'fallback'].includes(healthJson.aiMode));

    // 4. POST /api/ai -> 200 valid, 400 invalid, 413 oversized, 405 wrong method
    const okAi = await fetch(`${baseUrl}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'grievance_triage',
        payload: {
          title: 'Water cooler leaking near lab',
          description: 'Drinking water cooler overflowing on 2nd floor.',
          location: 'Aryabhatta CSE Block'
        }
      })
    });
    assert.equal(okAi.status, 200);
    const okJson = await okAi.json();
    assert.ok(okJson.category);

    const badAi = await fetch(`${baseUrl}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'invalid_task', payload: {} })
    });
    assert.equal(badAi.status, 400);

    const hugeAi = await fetch(`${baseUrl}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'study_tip', payload: { summary: 'X'.repeat(20_000) } })
    });
    assert.equal(hugeAi.status, 413);

    const wrongMethod = await fetch(`${baseUrl}/api/ai`, { method: 'GET' });
    assert.equal(wrongMethod.status, 405);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
