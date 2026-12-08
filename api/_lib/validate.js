/**
 * Input validation and sanitization helpers for server API endpoints.
 * Keeps payloads strictly bounded and removes control characters.
 */

export const MAX_TEXT_LENGTH = 1200;
export const MAX_TITLE_LENGTH = 160;
export const MAX_LOCATION_LENGTH = 120;
export const MAX_CONTEXT_LENGTH = 2000;

export const ALLOWED_TASKS = new Set([
  'grievance_triage',
  'study_tip',
  'analytics_summary',
  'campus_qa'
]);

/**
 * Strip ASCII control characters (except newline/tab) and collapse whitespace.
 * @param {unknown} value
 * @param {number} maxLength
 * @returns {string}
 */
export function sanitizeText(value, maxLength = MAX_TEXT_LENGTH) {
  if (typeof value !== 'string') return '';
  // Remove C0/C1 control characters while preserving normal newlines/tabs
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength).trim();
}

/**
 * Validate and normalize an incoming POST /api/ai request body.
 * @param {unknown} body
 * @returns {{ ok: true, data: object } | { ok: false, error: string }}
 */
export function validateAiRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const task = sanitizeText(body.task, 40);
  if (!ALLOWED_TASKS.has(task)) {
    return { ok: false, error: 'Unsupported or missing AI task.' };
  }

  const payload = body.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Payload must be a JSON object.' };
  }

  if (task === 'grievance_triage') {
    const title = sanitizeText(payload.title, MAX_TITLE_LENGTH);
    const description = sanitizeText(payload.description, MAX_TEXT_LENGTH);
    const location = sanitizeText(payload.location, MAX_LOCATION_LENGTH);

    if (title.length < 3 && description.length < 5) {
      return { ok: false, error: 'Complaint title or description is too short.' };
    }

    return {
      ok: true,
      data: {
        task,
        payload: { title, description, location }
      }
    };
  }

  if (task === 'study_tip' || task === 'analytics_summary') {
    const summary = sanitizeText(payload.summary, MAX_CONTEXT_LENGTH);
    if (!summary) {
      return { ok: false, error: 'Summary context is required.' };
    }
    return {
      ok: true,
      data: { task, payload: { summary } }
    };
  }

  // campus_qa
  const question = sanitizeText(payload.question, 400);
  const context = sanitizeText(payload.context, MAX_CONTEXT_LENGTH);
  if (question.length < 3) {
    return { ok: false, error: 'Question must be at least 3 characters.' };
  }

  return {
    ok: true,
    data: { task, payload: { question, context } }
  };
}
