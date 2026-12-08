/**
 * Client-side wrapper for the shared /api/ai serverless endpoint.
 * Includes deterministic client-side fallback if /api/ai is unreachable.
 */

import { classifyGrievanceByRules } from './grievance-rules.js';

function localClientFallback(task, payload) {
  if (task === 'grievance_triage') {
    return classifyGrievanceByRules(payload);
  }
  if (task === 'study_tip') {
    return {
      explanation: 'Prioritize exams within 7 days and allocate extra revision blocks to high-difficulty topics.',
      source: 'fallback'
    };
  }
  if (task === 'analytics_summary') {
    return {
      explanation: 'Address breached high-priority tickets and recurring location hotspots to raise campus health.',
      source: 'fallback'
    };
  }
  return {
    inScope: true,
    answer: 'Answering directly from verified local campus records.',
    source: 'fallback'
  };
}

/**
 * Call the shared server AI endpoint with automatic local fallback.
 * @param {string} task
 * @param {object} payload
 * @param {typeof fetch} [fetchFn]
 */
export async function callSharedAi(task, payload, fetchFn = globalThis.fetch) {
  try {
    const res = await fetchFn('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, payload })
    });

    if (!res.ok) {
      return localClientFallback(task, payload);
    }

    const data = await res.json();
    if (!data || typeof data !== 'object') {
      return localClientFallback(task, payload);
    }
    return data;
  } catch {
    return localClientFallback(task, payload);
  }
}

/**
 * Query server /api/health to detect whether live Gemini or Rule Fallback is active.
 * @param {typeof fetch} [fetchFn]
 */
export async function checkApiHealth(fetchFn = globalThis.fetch) {
  try {
    const res = await fetchFn('/api/health');
    if (!res.ok) return { ok: false, aiMode: 'fallback' };
    return await res.json();
  } catch {
    return { ok: false, aiMode: 'fallback' };
  }
}
