<img src="./assets/brand/logo.png" alt="CampusPulse four-block geometric logo in navy and amber" width="96" height="96" />

# CampusPulse

CampusPulse is a modular, deployable smart-campus operations and academic planning web application built for the **"Build Smarter Ecosystems"** theme. It unifies **grievance triage**, **study & exam planning**, **75% attendance risk management**, **academic calendar clash & workload planning**, and **campus health analytics** in a zero-dependency web stack.

### Logo

Three navy geometric blocks represent the core campus pillars (grievances, academic planning, and analytics), unified around the rotated amber block representing the active pulse of what needs attention.

---

## Problem Statement & Why It Matters

- **Students** face opaque complaint queues with no SLA accountability, poor exam preparation prioritization across overlapping deadlines, and silent attendance drops below the mandatory 75% threshold.
- **Administrators** lack structured priority queues, repeat-issue hotspot alerts, cohort-wide attendance visibility, and cross-course exam clash detection to allocate limited staff proactively.

---

## Features by Module

### Student Mode (`data-role="student"`)
- **Grievance Triage (`/modules/grievance`):** Complaint submission with length counters, quick location chips, debounced local triage preview (no AI API call on keystrokes), Gemini/fallback classification, SLA burn-down progress bar, keyboard-accessible priority formula tooltip, and interactive KPI filter buttons.
- **Study & Exam Planner (`/modules/planner`):** Priority-weighted daily study blocks across exam dates, assignment deadlines, difficulty, and remaining hours; "Mark Day Missed" dynamically re-plans remaining work; subscribes to admin-published calendar events via the shared event bus (`Published by admin` badge).
- **Attendance Guard (`/modules/attendance`):** 75% (configurable) attendance tracker calculating exact classes safe to skip or consecutive classes required to recover, ranked riskiest-first (`Critical`, `At Risk`, `Borderline`, `Safe`).
- **Campus Transparency Analytics (`/modules/analytics`):** Read-only Campus Health Score, formula breakdown, 7-day trend SVG chart, and category backlog SVG chart, each paired with a toggleable HTML data table.

### Admin Mode (`data-role="admin"`)
- **Triage Queue (`/modules/grievance`):** Sorted queue (SLA breached first, then priority score, then ticket age), department & status filters, repeat-issue `(location, category)` hotspot table, status workflow (`Open` -> `In Progress` -> `Resolved`), and resolution notes.
- **Academic Calendar (`/modules/calendar`):** Add/edit/delete exams (`weight 3`) and assignments (`weight 1`), same-class/same-day exam clash detection with nearest-free-day suggestions, rolling 7-day workload heat strip with configurable crunch-week threshold, and **Publish to Student Planner** (writes shared storage + emits `calendar:published`).
- **Attendance Overview (`/modules/attendance-overview`):** Deterministic 48-student synthetic cohort (`23BCS1001`–`23BCS1048`, roll numbers only) across 5 subjects, class-average ranking, distribution bars, sortable/filterable at-risk list, AI/template reminder draft preview (`Preview only, nothing is sent`), and formula-safe CSV export.
- **Admin Analytics (`/modules/analytics`):** Campus Health Score breakdown, charts + accessible tables, and AI-assisted Operations Brief generator.

---

## Architecture ("AI Proposes, Code Verifies")

Modules **never import each other**; they communicate strictly via `/shared/storage.js` and `/shared/event-bus.js`. All domain constants live in `/shared/config.js`.

```text
+-----------------------------------------------------------------------+
|             Browser (Static HTML / CSS / Native ES Modules)           |
|  [data-role="student" | "admin"]   |   localStorage (validated load)  |
|                                                                       |
|  Shared Layer: config.js, grievance-rules.js, storage.js,             |
|                event-bus.js, role.js, ai-client.js, seed.js, utils.js |
|                                                                       |
|  Independent Modules (/modules/<name>/{logic, ui, tests}):            |
|   - grievance   - planner   - attendance                              |
|   - calendar    - attendance-overview   - analytics                   |
+----------------------------------+------------------------------------+
                                   | POST /api/ai (JSON <= 16 KB)
                                   v
+-----------------------------------------------------------------------+
|                Vercel Serverless Functions (/api)                     |
|  1. Method check (POST) + IP Rate Limiter (25 req/min)                |
|  2. Body size limit (16 KB) + Schema/Length Validation & Sanitization |
|  3. Shared AI Service (api/_lib/ai-service.js):                       |
|       -> Prompt-injection delimiter (<untrusted_user_data>)           |
|       -> 10-min TTL in-memory cache                                   |
|       -> Gemini REST API (GEMINI_API_KEY, server-only)                |
|       -> Strict enum/range validation -> Deterministic rule fallback  |
+-----------------------------------------------------------------------+
```

| Responsibility | Handled By | Why |
| :--- | :--- | :--- |
| Complaint category, initial urgency, sentiment | **Gemini AI** (with rule fallback) | Unstructured natural language triage |
| Short study focus tip, ops brief, reminder draft | **Gemini AI** (with template fallback) | Concise human-readable summaries |
| Department routing, safety risk, repeat count, priority score | **Deterministic Code** | Auditable, consistent SLA & safety enforcement |
| SLA timers, burn-down bar, clashes, study plan, 75% math, health score | **Deterministic Code** | Zero hallucination in math or scheduling |

---

## Scoring & Scheduling Formulas

- **Grievance Priority Score:** `priorityScore = urgency (1..5) * safetyRisk (1..3) * repeatCount (>=1)`
- **SLA Target Hours:** `4h` (Critical: urgency 5 or safetyRisk 3), `12h` (High: urgency 4), `24h` (Medium: urgency 3), `48h` (Low: urgency 1-2).
- **SLA Burn-Down Bar:** `fractionRemaining = clamp((slaMs - elapsedMs) / slaMs, 0, 1)`; green (`>25%`), amber (`<=25%`), crimson (`0%` / breached).
- **Attendance 75% Rule:**
  - Safe skip allowance (when `>= target%`): `floor(attended / (target/100) - conducted)`
  - Recovery classes (when `< target%`): `ceil((target/100 * conducted - attended) / (1 - target/100))`
- **Study Planner Priority:** `(12 / max(0.5, nearestTargetDays)) * (1 + (difficulty - 1) * 0.25) * (1 + min(1, remainingHours / 15))`
- **Academic Calendar Workload:** `exam = 3`, `assignment = 1`, summed over a rolling 7-day window `[D .. D + 6]`; crunch week flagged when `rolling7DayScore > threshold` (default `7`).
- **Campus Health Score (`0–100`):** `100 - volumePenalty (max 35) - resolutionTimePenalty (max 35, >8h baseline) - hotspotPenalty (max 30)`.

---

## Security Measures

- **Server-only API key:** `GEMINI_API_KEY` is read solely in `api/_lib/ai-service.js` and `api/health.js`; never exposed to the browser or committed (`.env` is in `.gitignore`).
- **Strict Security Headers (`vercel.json` & `dev-server.js`):** Strict `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, Google Fonts explicitly scoped to `fonts.googleapis.com` and `fonts.gstatic.com`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `Cache-Control: no-store` on `/api/*`.
- **Server Input & Prompt-Injection Hardening:** Strict method checks, `16 KB` body cap, `25 req/min` IP rate limit, control-character stripping, length limits, `<untrusted_user_data>` delimiters, strict enum validation on Gemini JSON outputs, and generic `500` error responses with no stack traces.
- **XSS, CSV & Storage Protection:** All dynamic UI text passes through `escapeHtml()`; CSV cells starting with `=`, `+`, `-`, `@` are prefixed with `'`; `localStorage` data is structurally validated by `isValidPersistedState()` on load and resets cleanly if corrupted.
- **Zero Runtime Dependencies:** `0` third-party npm runtime dependencies (`package-lock.json` included; `npm audit` reports `0 vulnerabilities`).

---

## Accessibility Measures

- Semantic landmarks (`<aside>`, `<main>`, `<footer>`, `<header>`), working skip link (`#main-content`), single `<h1>` per active view with `h1 -> h2 -> h3` hierarchy.
- Programmatic `<label for="...">` on every input, `aria-describedby` linking inputs to hints/validation alerts, and `aria-live` regions for dynamic triage previews and announcements.
- Keyboard-navigable tabs (`ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End`), `aria-current="page"` on active tab, focus transfer to the new view's `<h1>` on view/module/role switches, keyboard-focusable priority formula tooltips, `>=44px` mobile touch targets, `prefers-reduced-motion` support, computed WCAG AA contrast pairs, and data-table alternatives for all charts.

---

## Setup, Tests & Deployment

### Local Development
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Set `GEMINI_API_KEY` (optional; if omitted or invalid, Rule Fallback mode activates automatically) and optional `GEMINI_MODEL=gemini-2.5-flash`.
3. Start the local server (static frontend + `/api/*` endpoints):
   ```bash
   npm start
   ```
   Open `http://localhost:3000`.

### Lint & Tests
```bash
npm run lint           # Static syntax, sink, secret & module-boundary check (38 JS files)
npm test               # Unit & server-integration suite (52 tests, 0 failures)
npm run test:coverage  # Node built-in test runner with coverage report (94.12% line coverage)
```

> **Test Scope Note:** Automated tests cover all pure module logic, shared utilities, server API handlers, CSP parity, and local HTTP integration. The browser UI layer (`modules/*/ui/*.js`, `app.js`, `styles.css`) is verified manually and not by automated browser/DOM tests.

### Vercel Deployment
1. Push repository to GitHub/GitLab/Bitbucket.
2. Import project in Vercel (**Framework Preset:** `Other`, **Build Command:** none, **Output Directory:** `.`).
3. Add environment variables in **Project Settings -> Environment Variables**:
   - `GEMINI_API_KEY` (required for live Gemini mode; optional for fallback demo)
   - `GEMINI_MODEL` (optional, defaults to `gemini-2.5-flash`)
4. Deploy and verify `GET /api/health` returns `{"ok":true,"aiMode":"gemini"}`.

---

## 3-Minute Demo Walkthrough Script

1. **0:00–0:45 (Student Grievance & Live Preview):** Stay in **Student** mode on **Grievances**. Click the **Nilgiri Hostel** quick chip, type `"Sparking corridor switchboard"` + description, observe the debounced live local preview (`Predicted route: Estate & Electrical Maintenance | Est. SLA: 4h`), then submit to see AI triage + priority score + SLA burn-down bar. Click the **SLA Breached** KPI button to filter, then click again to clear.
2. **0:45–1:30 (Planner & Attendance):** Open **Study Plan**, mark today missed (`Mark Day Missed`) to watch remaining tasks shift automatically. Open **Attendance**, click `+1 Missed` / `+1 Attended` on `Operating Systems` to see the consecutive recovery count update live.
3. **1:30–2:15 (Admin Theme, Triage & Calendar Publish):** Switch top-left role toggle to **Admin** (`ADMIN MODE` badge + deep teal theme). View **Triage Queue** hotspots and update a ticket status. Switch to **Academic Calendar**, note the clash warning on `B.Tech CSE Sem 5`, click the one-click reschedule button, then click **Publish to Student Planner**. Switch back to **Student** -> **Study Plan** to see `"Published by admin"` badges and updated schedule.
4. **2:15–3:00 (Admin Cohort Attendance & Analytics):** Switch back to **Admin** -> **Attendance Overview**, filter by `CS304`, click **Draft Reminder** (`Preview only, nothing is sent`), and export CSV. Open **Analytics** to inspect the Campus Health Score formula breakdown and toggle chart data tables.

---

## Limitations

- **No Database:** Data is seeded in the browser and user edits persist per browser in `localStorage` only (resettable via **Reset Demo Data**).
- **Demo Role Toggle (Not Real Authentication):** Switching between Student and Admin is a client-side UI demonstration toggle (`data-role`), not authenticated RBAC or server-enforced authorization.
- **In-Memory Serverless Cache & Rate Limit:** Per-IP rate limiting (`25 req/min`) and AI caching (`10 min` TTL) live in serverless function memory and reset on cold starts or across parallel instances.
- **Synthetic Data:** All campus tickets, schedules, and the 48-student cohort (`23BCS1001`–`23BCS1048`) are synthetic demo data.
- **Manual UI Verification:** Automated `node --test` coverage applies to logic, shared, API, and server-integration code; browser UI rendering and keyboard flows are verified manually rather than by automated E2E tests.
