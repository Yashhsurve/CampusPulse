/**
 * Shared pure utility functions used across CampusPulse modules.
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/**
 * Escape text safely before inserting into HTML templates.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Clamp a number between min and max.
 * @param {number} num
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(num, min, max) {
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

/**
 * Generate a short readable ID with a prefix.
 * @param {string} prefix
 * @returns {string}
 */
export function generateId(prefix = 'CP') {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${ts}${rand}`;
}

/**
 * Return local YYYY-MM-DD date string for a Date or timestamp.
 * @param {Date|number|string} input
 * @returns {string}
 */
export function toIsoDate(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Add whole days to a YYYY-MM-DD date string in UTC-safe date arithmetic.
 * @param {string} isoDate
 * @param {number} days
 * @returns {string}
 */
export function addDaysIso(isoDate, days) {
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Whole day difference (targetDate - baseDate) using YYYY-MM-DD strings.
 * @param {string} baseIso
 * @param {string} targetIso
 * @returns {number}
 */
export function diffDaysIso(baseIso, targetIso) {
  const a = Date.parse(`${baseIso}T00:00:00Z`);
  const b = Date.parse(`${targetIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Format hours into compact human-readable duration (e.g. "4h 30m" or "1d 6h").
 * @param {number} totalHours
 * @returns {string}
 */
export function formatHoursCompact(totalHours) {
  const abs = Math.abs(totalHours);
  const mins = Math.round(abs * 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

/**
 * Format an ISO timestamp into a concise readable string.
 * @param {string} isoString
 * @returns {string}
 */
export function formatDateTime(isoString) {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return 'Unknown';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

/**
 * Create an accessible DOM element from an HTML string safely when needed.
 * All dynamic data interpolated into HTML MUST pass through escapeHtml().
 */
export function setSafeHtml(container, html) {
  if (!container) return;
  container.innerHTML = html;
}
