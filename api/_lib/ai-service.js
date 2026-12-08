/**
 * Shared AI Service for CampusPulse.
 * Principle: AI proposes classification and short explanations only;
 * deterministic application code verifies routing, scores, and schedules.
 *
 * Uses Gemini REST API when GEMINI_API_KEY is configured on the server,
 * with response caching and a deterministic rule-based fallback.
 */

export const GRIEVANCE_CATEGORIES = [
  'Electrical & Safety',
  'Water & Plumbing',
  'Hostel & Housekeeping',
  'IT & Wi-Fi',
  'Mess & Food',
  'Academic & Labs',
  'Campus Security',
  'General Admin'
];

export const SENTIMENTS = ['Urgent', 'Frustrated', 'Neutral'];

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_SIZE = 200;

const responseCache = new Map();

/**
 * Deterministic rule-based fallback used whenever GEMINI_API_KEY is absent
 * or an upstream API call fails/times out.
 */
export function runRuleBasedFallback(task, payload) {
  if (task === 'grievance_triage') {
    return classifyGrievanceByRules(payload);
  }
  if (task === 'study_tip') {
    return {
      explanation:
        'Focus first on subjects with the nearest exam date and highest difficulty. Break sessions into 50-minute blocks with short reviews.',
      source: 'fallback'
    };
  }
  if (task === 'analytics_summary') {
    return {
      explanation:
        'Prioritize unresolved high-urgency tickets and recurring location hotspots first to reduce SLA breaches and lift overall campus health.',
      source: 'fallback'
    };
  }
  if (task === 'campus_qa') {
    return {
      answer:
        'Live AI explanation is unavailable right now; answering directly from verified campus records.',
      inScope: true,
      source: 'fallback'
    };
  }
  return { source: 'fallback' };
}

/**
 * Rule-based grievance classifier. Always returns validated fields.
 * @param {{ title?: string, description?: string, location?: string }} payload
 */
export function classifyGrievanceByRules({ title = '', description = '', location = '' }) {
  const text = `${title} ${description} ${location}`.toLowerCase();

  let category = 'General Admin';
  if (/(spark|short circuit|wire|shock|power|outage|breaker|elevator|lift|fire|smoke|fan|light|ac\b)/.test(text)) {
    category = 'Electrical & Safety';
  } else if (/(water|leak|pipe|tap|drinking|cooler|flush|drain|sewage|toilet|washroom|bathroom)/.test(text)) {
    category = 'Water & Plumbing';
  } else if (/(wifi|wi-fi|internet|lan|router|network|portal|login|projector|server|bandwidth)/.test(text)) {
    category = 'IT & Wi-Fi';
  } else if (/(mess|food|canteen|hygiene|breakfast|lunch|dinner|roti|dal|stale|insect|spoiled)/.test(text)) {
    category = 'Mess & Food';
  } else if (/(lab|equipment|oscilloscope|computer|library|exam|timetable|classroom|bench|attendance)/.test(text)) {
    category = 'Academic & Labs';
  } else if (/(security|guard|gate|theft|ragging|harass|stranger|cctv|lock|intruder|dark path)/.test(text)) {
    category = 'Campus Security';
  } else if (/(hostel|room|mattress|cupboard|cleaning|garbage|pest|mosquito|warden|laundry)/.test(text)) {
    category = 'Hostel & Housekeeping';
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

  const reason = `Classified as ${category} (urgency ${urgency}/5) based on reported issue keywords.`;

  return {
    category,
    urgency,
    sentiment,
    reason,
    source: 'fallback'
  };
}

function buildCompactPrompt(task, payload) {
  if (task === 'grievance_triage') {
    return [
      'Classify this campus complaint as strict JSON only with keys: category, urgency, sentiment, reason.',
      `Allowed category: ${GRIEVANCE_CATEGORIES.join(' | ')}.`,
      'urgency: integer 1 (minor) to 5 (critical safety/outage).',
      `Allowed sentiment: ${SENTIMENTS.join(' | ')}.`,
      'reason: max 18 words, plain text.',
      `Title: ${payload.title}`,
      `Location: ${payload.location || 'Unspecified'}`,
      `Description: ${payload.description}`
    ].join('\n');
  }

  if (task === 'study_tip') {
    return [
      'Return strict JSON {"explanation":"..."} with 1-2 actionable sentences (max 35 words) for this student plan summary:',
      payload.summary
    ].join('\n');
  }

  if (task === 'analytics_summary') {
    return [
      'Return strict JSON {"explanation":"..."} with 1-2 neutral operational sentences (max 40 words) summarizing:',
      payload.summary
    ].join('\n');
  }

  return [
    'Answer strictly from the provided Campus Data. If unrelated or missing from data, return {"inScope":false,"answer":"I can only answer questions about CampusPulse campus facilities, rules, schedules, and tickets."}.',
    'Otherwise return strict JSON {"inScope":true,"answer":"..."} (max 60 words).',
    `Campus Data:\n${payload.context}`,
    `Question: ${payload.question}`
  ].join('\n');
}

function normalizeGeminiOutput(task, rawJson, payload) {
  if (!rawJson || typeof rawJson !== 'object') {
    return null;
  }

  if (task === 'grievance_triage') {
    const category = GRIEVANCE_CATEGORIES.includes(rawJson.category)
      ? rawJson.category
      : classifyGrievanceByRules(payload).category;

    const parsedUrgency = Number(rawJson.urgency);
    const urgency = Number.isInteger(parsedUrgency) && parsedUrgency >= 1 && parsedUrgency <= 5
      ? parsedUrgency
      : classifyGrievanceByRules(payload).urgency;

    const sentiment = SENTIMENTS.includes(rawJson.sentiment)
      ? rawJson.sentiment
      : 'Neutral';

    const reason = typeof rawJson.reason === 'string' && rawJson.reason.trim()
      ? rawJson.reason.trim().slice(0, 180)
      : `Classified as ${category} with urgency ${urgency}/5.`;

    return { category, urgency, sentiment, reason, source: 'gemini' };
  }

  if (task === 'study_tip' || task === 'analytics_summary') {
    if (typeof rawJson.explanation !== 'string' || !rawJson.explanation.trim()) {
      return null;
    }
    return {
      explanation: rawJson.explanation.trim().slice(0, 300),
      source: 'gemini'
    };
  }

  if (task === 'campus_qa') {
    if (typeof rawJson.answer !== 'string' || !rawJson.answer.trim()) {
      return null;
    }
    return {
      inScope: Boolean(rawJson.inScope),
      answer: rawJson.answer.trim().slice(0, 400),
      source: 'gemini'
    };
  }

  return null;
}

function getCached(cacheKey) {
  const entry = responseCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(cacheKey);
    return null;
  }
  return entry.value;
}

function setCached(cacheKey, value) {
  if (responseCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  responseCache.set(cacheKey, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function clearAiCache() {
  responseCache.clear();
}

/**
 * Execute an AI task using Gemini if configured, or fall back deterministically.
 * Accepts optional fetchFn/apiKey overrides for unit testing.
 */
export async function executeAiTask(
  task,
  payload,
  {
    apiKey = process.env.GEMINI_API_KEY,
    model = process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    fetchFn = globalThis.fetch,
    timeoutMs = 7000
  } = {}
) {
  const cacheKey = `${task}:${JSON.stringify(payload)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey || trimmedKey === 'your_gemini_api_key_here' || typeof fetchFn !== 'function') {
    const fallback = runRuleBasedFallback(task, payload);
    setCached(cacheKey, fallback);
    return { ...fallback, cached: false };
  }

  const prompt = buildCompactPrompt(task, payload);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(trimmedKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 180,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleanedJson);
    const normalized = normalizeGeminiOutput(task, parsed, payload);

    if (!normalized) {
      throw new Error('Malformed Gemini JSON response');
    }

    setCached(cacheKey, normalized);
    return { ...normalized, cached: false };
  } catch {
    const fallback = runRuleBasedFallback(task, payload);
    setCached(cacheKey, fallback);
    return { ...fallback, cached: false };
  } finally {
    clearTimeout(timer);
  }
}
