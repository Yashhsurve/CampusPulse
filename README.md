<div align="center">
  <img src="./assets/brand/logo.png" alt="CampusPulse Logo" width="88" height="88" />
  <h1>CampusPulse</h1>
  <p><strong>AI-assisted grievance triage, deadline-aware study planning, attendance risk simulation, and campus operations intelligence.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Node.js-20%2B-141923?style=flat-square" alt="Node.js 20+" />
    <img src="https://img.shields.io/badge/Runtime_Deps-0-0E7490?style=flat-square" alt="Zero Runtime Dependencies" />
    <img src="https://img.shields.io/badge/Unit_Tests-52_Passing-15803D?style=flat-square" alt="52 Unit Tests Passing" />
    <img src="https://img.shields.io/badge/Line_Coverage-94.03%25-15803D?style=flat-square" alt="94.03% Line Coverage" />
    <img src="https://img.shields.io/badge/Axe_A11y-0_Violations-0E7490?style=flat-square" alt="Zero Axe Accessibility Violations" />
    <img src="https://img.shields.io/badge/License-MIT-D97706?style=flat-square" alt="MIT License" />
  </p>

  <p>
    <a href="#3-minute-judge-click-through">Demo Walkthrough</a> ·
    <a href="#screenshots">Screenshots</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="./docs/SCORING.md">Scoring Math</a> ·
    <a href="./docs/API.md">API Reference</a> ·
    <a href="./TESTING.md">Testing</a>
  </p>
  <p><a href="https://campus-pulse-coral.vercel.app/"><strong>Live Demo</strong></a> · No login needed: use the Student/Admin switch in the sidebar</p>
</div>

---

## Problem & Solution

University campuses generate continuous operational signals across hostel maintenance, academic schedules, and student attendance, yet these workflows live in disconnected spreadsheets and complaint forms.

- **Students** face opaque ticket queues after filing urgent safety or Wi-Fi issues, static exam timetables that break on missed study days, and surprise detentions from miscalculating the 75% attendance margin.
- **Administrators** lack automated priority sorting by safety risk and recurring location clusters, clash detection when scheduling cohort assessments, and early intervention visibility across courses.

**CampusPulse** unifies Student and Admin workflows in one lightweight, zero-runtime-dependency web application built around a strict principle: **AI proposes classifications and summaries; deterministic code enforces all routing, SLA deadlines, attendance math, and health scores.**

---

## 3-Minute Judge Click-Through

Follow the complete script in [`docs/DEMO.md`](./docs/DEMO.md):

1. **Open & Verify AI Health (`0:15`):** Open the [live demo](https://campus-pulse-coral.vercel.app/). The sidebar status pill shows `AI: Gemini Live` (or `AI: Rules Fallback` if no key is configured) via `GET /api/health`. To run it locally instead, see Getting Started.
2. **Student Workflow (`1:00`):** File an urgent electrical complaint under **Grievances** (watch live deterministic triage preview update while typing, then submit via `POST /api/ai`). Switch to **Study Plan** to mark a missed day and watch deadlines rebalance cleanly; open **Attendance** to simulate skipping vs consecutive recovery classes.
3. **Admin Operations (`1:45`):** Toggle **Student -> Admin** in the header switch (smooth transition to teal `#0E7490` and `ADMIN MODE` badge with zero layout shift). Review **Triage Queue** ordered by SLA breach and repeat hotspots, publish a deadline in **Academic Calendar** (synced via `appEventBus`), export anonymized at-risk cohort rows from **Attendance Overview**, and inspect **Campus Analytics**.

---

## Screenshots

### Desktop (`1440x900`) & Mobile (`390x844`)

| View | Desktop (`1440x900`) | Mobile (`390x844`) |
| --- | --- | --- |
| **Student Grievances** | ![Student Grievances Desktop](./docs/screenshots/student-grievance-1440x900.png) | ![Student Grievances Mobile](./docs/screenshots/mobile/student-grievance-390x844.png) |
| **Student Study Plan** | ![Student Study Plan Desktop](./docs/screenshots/student-planner-1440x900.png) | ![Student Study Plan Mobile](./docs/screenshots/mobile/student-planner-390x844.png) |
| **Student Attendance** | ![Student Attendance Desktop](./docs/screenshots/student-attendance-1440x900.png) | ![Student Attendance Mobile](./docs/screenshots/mobile/student-attendance-390x844.png) |
| **Admin Triage Queue** | ![Admin Triage Desktop](./docs/screenshots/admin-triage-1440x900.png) | ![Admin Triage Mobile](./docs/screenshots/mobile/admin-triage-390x844.png) |
| **Admin Academic Calendar** | ![Admin Calendar Desktop](./docs/screenshots/admin-calendar-1440x900.png) | ![Admin Calendar Mobile](./docs/screenshots/mobile/admin-calendar-390x844.png) |
| **Admin Cohort Attendance** | ![Admin Cohort Attendance Desktop](./docs/screenshots/admin-attendance-1440x900.png) | ![Admin Cohort Attendance Mobile](./docs/screenshots/mobile/admin-attendance-390x844.png) |

---

## Modules

| Role | Module | Capabilities | Code |
| --- | --- | --- | --- |
| **Student & Admin** | **Grievances / Triage Queue** | AI-assisted category & urgency classification, deterministic department routing, 4h-48h SLAs, repeat-hotspot clustering, status & resolution tracking | [`modules/grievance`](./modules/grievance/logic/grievance-logic.js) |
| **Student** | **Study Plan** | Exam & deadline priority scheduling (`urgency * difficulty * workload`), missed-day rebalancing, daily capacity cap, progress logging | [`modules/planner`](./modules/planner/logic/planner-logic.js) |
| **Student** | **Attendance Guard** | Configurable threshold (`50%-95%`, `75%` default), skip margin calculation, consecutive must-attend recovery count | [`modules/attendance`](./modules/attendance/logic/attendance-logic.js) |
| **Admin** | **Academic Calendar** | Real calendar date validation, duplicate checks, same-class exam clash detection, rolling 7-day crunch alerts, nearest-free-day search, publish via event bus | [`modules/calendar`](./modules/calendar/logic/calendar-logic.js) |
| **Admin** | **Attendance Overview** | Deterministic 48-student anonymized cohort (`23BCS001`-`23BCS048`), lowest-average course ranking, formula-safe CSV roster export | [`modules/attendance-overview`](./modules/attendance-overview/logic/attendance-overview-logic.js) |
| **Admin** | **Campus Analytics** | Campus Health Score (`0-100`) penalty model, 7-day opened vs resolved chart, category SLA breakdown, optional AI summary & Campus Policy Q&A | [`modules/analytics`](./modules/analytics/logic/analytics-logic.js) |

---

## Hybrid Intelligence: AI Proposes, Code Verifies

| Stage | Responsibility | Fallback Guarantee |
| --- | --- | --- |
| **Unstructured Understanding** | Gemini classifies complaint `category`, `urgency` (`1-5`), `sentiment`, study tip, analytics summary, and Q&A (`POST /api/ai`). | Automatic deterministic rule classifier (`shared/grievance-rules.js`) on missing key, timeout (`7000 ms`), HTTP 429, or malformed JSON. |
| **Safety & Department Routing** | Code maps categories to campus departments and escalates safety risk (`1-3`) from verified hazard patterns. | Identical deterministic path offline and online. |
| **Priority & SLA Calculation** | Code computes `priorityScore = urgency * safetyRisk * repeatCount` and assigns `4h / 12h / 24h / 48h` SLAs. | Never overridden by prompt text. |
| **Academic & Attendance Math** | Code computes skip margin, recovery streak, rolling 7-day exam weight, and health score penalties. | Zero LLM dependency for math. |

---

## Architecture

Each module under `modules/` is strictly isolated and forbidden from importing sibling modules (verified automatically by `scripts/lint.js`). Communication occurs only through [`shared/storage.js`](./shared/storage.js) and the pub/sub [`shared/event-bus.js`](./shared/event-bus.js). Deep dive: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) and [`docs/DECISIONS.md`](./docs/DECISIONS.md).

```mermaid
flowchart LR
  Shell["index.html + app.js + styles.css"] --> Bus["shared/event-bus.js"]
  Shell --> Store["shared/storage.js"]
  Bus --> Grievance["modules/grievance"]
  Bus --> Planner["modules/planner"]
  Bus --> Calendar["modules/calendar"]
  Shell --> Attendance["modules/attendance"]
  Shell --> Overview["modules/attendance-overview"]
  Shell --> Analytics["modules/analytics"]
  Grievance --> Rules["shared/grievance-rules.js"]
  Analytics --> Rules
  Grievance --> Api["api/ai.js (Rate Limit + Validation)"]
  Api -->|GEMINI_API_KEY| Gemini["Google Gemini API"]
  Api -->|Fallback| Rules
```

```text
CampusPulse/
|-- api/
|   |-- _lib/               # ai-service.js (cache + timeout + fallback), rate-limit.js, validate.js
|   |-- ai.js               # POST /api/ai serverless handler
|   `-- health.js           # GET /api/health readiness endpoint
|-- assets/brand/           # Cropped PNG icons, touch icon, and hand-tuned SVG favicon
|-- docs/                   # ARCHITECTURE, DECISIONS, API, SCORING, DEMO, screenshots/
|-- modules/
|   |-- analytics/          # Campus Health Score, 7-day trend, policy Q&A
|   |-- attendance/         # Student 75% attendance guard
|   |-- attendance-overview/# Admin 48-student cohort tracker & CSV export
|   |-- calendar/           # Admin academic calendar, clashes & crunch weeks
|   |-- grievance/          # Student submission + Admin triage queue
|   `-- planner/            # Dynamic priority-weighted study planner
|-- scripts/                # lint.js, format.js, generate-icons tooling
|-- shared/                 # config.js, event-bus.js, grievance-rules.js, role.js, seed.js, storage.js, utils.js
|-- tests/e2e/              # Playwright layout matrix + @axe-core/playwright suite
|-- app.js                  # Root workspace controller, role switcher, navigation & motion
|-- dev-server.js           # Zero-dependency local Node server with /api routing & shared CSP
|-- index.html              # Semantic app shell
|-- styles.css              # Design tokens, dual-role theme, responsive mobile/tablet shell
`-- vercel.json             # Production security headers & CSP parity
```

---

## Deterministic Scoring Examples

Verified directly against [`shared/seed.js`](./shared/seed.js) (full derivations in [`docs/SCORING.md`](./docs/SCORING.md)):

- **High-Hazard Grievance (`GRV-901`):** `urgency = 5`, `safetyRisk = 3` (electrical spark), `repeatCount = 1` -> `priorityScore = 5 * 3 * 1 = 15`, `SLA Target = 4h`, `elapsed = 6h` -> **SLA Breached** (floats to #1 in Admin queue).
- **Repeat Hotspot Boost (`GRV-909`):** `urgency = 4`, `safetyRisk = 1`, `repeatCount = 3` (3 open `IT & Wi-Fi` tickets in `Nilgiri Hostel - Block A`) -> `priorityScore = 12` (triggers High Hotspot warning).
- **Campus Health Score (Seed Baseline):** `100 - 35 (volume) - 10 (resolution time 16.7h avg) - 10 (1 High hotspot) = 45` (**Needs Attention**).
- **Attendance Guard (`75%` threshold):** `CS301 (28/34 = 82.35%)` -> **Safe** (`canSkip = 3` classes); `CS302 (22/32 = 68.75%)` -> **Critical** (`mustAttend = 8` consecutive classes).

---

## Hackathon Criteria Alignment

| Criterion | Implementation & Measured Verification |
| --- | --- |
| **Problem Fit ("Build Smarter Ecosystems")** | End-to-end campus operations uniting student grievance reporting, adaptive study planning, attendance guard, academic calendar clashes, and admin triage analytics. |
| **Code Quality & Maintainability** | Zero runtime dependencies (`package.json` `dependencies` empty); strict ES module boundaries enforced by `scripts/lint.js`; pure testable logic separated from UI templates. |
| **Security** | Unified strict CSP (`default-src 'self'; script-src 'self'`, zero inline scripts/styles) shared between `dev-server.js` and `vercel.json`; `escapeHtml` across attributes; CSV formula-injection neutralization; IP rate limiting + 16 KB body cap. |
| **Efficiency & Responsive UX** | Instant first paint with zero bundler bloat; verified `<= 1 px` Student/Admin sidebar/top-bar height parity; zero horizontal overflow across `320 px` to `1440 px`, `667x375` landscape, and `200%` text zoom. |
| **Testing & Verification** | `52/52` Node unit/integration tests passing (`94.03%` line coverage across `all files`), `npm run lint` passing (`42` files), `0` `@axe-core/playwright` violations at `360 px` across all 8 views (`tests/e2e/campuspulse.spec.js`), `0` npm vulnerabilities. *(Mobile Lighthouse CLI score: not measured — Lighthouse CLI not installed locally.)* |

---

## Getting Started

### Prerequisites

- **Node.js `>= 20.0.0`**

### Run Locally

```bash
git clone https://github.com/yashsurve/CampusPulse.git
cd CampusPulse
npm install
```

Create `.env` (optional; app operates cleanly in rule-based fallback mode without a key):

```ini
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
```

Start the server with API support:

```bash
npm start
```

Open `http://127.0.0.1:3000` (or `http://localhost:3000`). Check `http://127.0.0.1:3000/api/health` to confirm `{"ok":true,"aiMode":"gemini"}` or `"fallback"`.

---

## Deployment on Vercel

CampusPulse requires no build step (`framework: null`):

1. Push the repository to GitHub or run `npx vercel` from the project root.
2. Add `GEMINI_API_KEY` in **Vercel Project Settings -> Environment Variables** (Production & Preview).
3. `vercel.json` automatically configures strict security headers (`CSP`, `X-Frame-Options: DENY`, `HSTS`, `no-store` on `/api/*`), and `.vercelignore` excludes tests, scripts, and docs from serverless bundles.

---

## Testing & Linting

Full suite details live in [`TESTING.md`](./TESTING.md):

```bash
npm run check          # Static linter + all 52 unit & integration tests
npm run test:coverage  # Node native coverage report
npx playwright install chromium   # one-time browser download for e2e tests
npm run test:e2e       # Playwright 320-1440px responsive matrix + axe-core WCAG check
npm run format         # Verify LF line endings and file hygiene
```

---

## Roadmap & Known Limitations

### Roadmap

- Multi-tenant campus authentication (OAuth/OIDC) backed by persistent PostgreSQL storage in place of browser `localStorage`.
- Department-specific webhook notifications (email/Slack) on 4h Critical SLA escalation.
- Direct LMS timetable import (`.ics`) into the Student Study Plan and Admin Academic Calendar.

### Known Limitations

- **Client-Side Persistence:** State (tickets, study plan updates, published calendar events) persists per browser via `localStorage` rather than a shared server database.
- **Synthetic Cohort:** Admin Attendance Overview tracks a reproducible 48-student synthetic dataset (`23BCS001`-`23BCS048`) to keep PII out of the repository.
- **Process-Local Cache & Rate Limiter:** `/api/ai` in-memory rate limiting and caching reset on cold serverless container restarts.
- **Demo Role Switch:** The Student/Admin toggle is a client-side demo control, not authentication. Real deployments would add server-verified sign-in (see Roadmap).

---

## License & Author

Licensed under the [MIT License](./LICENSE).

Built by **Yash Surve** · [GitHub](https://github.com/yashhsurve)
