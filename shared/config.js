/**
 * Centralized domain constants, thresholds, weights, and operational limits.
 * Eliminates magic numbers across modules and serverless handlers.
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

export const GRIEVANCE_SENTIMENTS = ['Urgent', 'Frustrated', 'Neutral'];
export const GRIEVANCE_STATUSES = ['Open', 'In Progress', 'Resolved'];

export const DEPARTMENT_MAP = {
  'Electrical & Safety': 'Estate & Electrical Maintenance',
  'Water & Plumbing': 'Estate & Plumbing Services',
  'Hostel & Housekeeping': 'Hostel Administration',
  'IT & Wi-Fi': 'Computer Centre & Network',
  'Mess & Food': 'Hostel Mess Committee',
  'Academic & Labs': 'Academic & Lab Operations',
  'Campus Security': 'Campus Security & Estate',
  'General Admin': 'General Administration'
};

/** Deterministic SLA target hours mapped by urgency/safety tier. */
export const SLA_TARGET_HOURS = {
  CRITICAL: 4,
  HIGH: 12,
  MEDIUM: 24,
  LOW: 48,
  DUE_SOON_THRESHOLD: 2
};

/** Attendance threshold bounds (75% institutional rule by default). */
export const ATTENDANCE_CONFIG = {
  DEFAULT_THRESHOLD: 75,
  MIN_THRESHOLD: 50,
  MAX_THRESHOLD: 95,
  HIGH_BUCKET_PERCENT: 85
};

/** Academic calendar workload weights & crunch-week defaults. */
export const CALENDAR_CONFIG = {
  EXAM_WEIGHT: 3,
  ASSIGNMENT_WEIGHT: 1,
  DEFAULT_CRUNCH_THRESHOLD: 7,
  ROLLING_WINDOW_DAYS: 7,
  SEARCH_FREE_DAY_LIMIT: 60
};

/** Deterministic Campus Health Score penalty caps (starts at 100). */
export const HEALTH_SCORE_CONFIG = {
  MAX_SCORE: 100,
  MIN_SCORE: 0,
  MAX_VOLUME_PENALTY: 35,
  MAX_RESOLUTION_PENALTY: 35,
  MAX_HOTSPOT_PENALTY: 30,
  BASELINE_RESOLUTION_HOURS: 8,
  ACTIVE_TICKET_PENALTY: 4,
  BREACHED_TICKET_PENALTY: 4,
  RESOLUTION_HOUR_MULTIPLIER: 1.1,
  HIGH_HOTSPOT_PENALTY: 10,
  WATCH_HOTSPOT_PENALTY: 4,
  GRADE_HEALTHY: 80,
  GRADE_MODERATE: 60,
  GRADE_ATTENTION: 40
};

/** Server AI, caching, validation, and rate-limit bounds. */
export const AI_LIMITS = {
  CACHE_TTL_MS: 10 * 60 * 1000,
  MAX_CACHE_SIZE: 200,
  TIMEOUT_MS: 7000,
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX_REQUESTS: 25,
  MAX_BODY_BYTES: 16 * 1024,
  MAX_TEXT_LENGTH: 1200,
  MAX_TITLE_LENGTH: 160,
  MAX_LOCATION_LENGTH: 120,
  MAX_CONTEXT_LENGTH: 2000
};

/** Single source of truth for Content-Security-Policy across dev-server and Vercel. */
export const SECURITY_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; img-src 'self' data:; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";
