# Testing & Quality Assurance

CampusPulse combines fast zero-dependency Node unit/integration tests, static security/lint verification, and headless Chromium Playwright + axe-core browser regression tests.

## Quick Commands

| Command | Purpose |
| --- | --- |
| `npm run check` | Runs `npm run lint` followed by `npm test`. |
| `npm test` | Executes all unit and integration suites (`shared/tests/*.test.js` and `modules/*/tests/*.test.js`) via Node's native test runner. |
| `npm run test:coverage` | Runs all unit/integration tests with `--experimental-test-coverage` line/branch/function reporting. |
| `npm run test:e2e` | Launches Playwright against the local app server (`tests/e2e/campuspulse.spec.js`) across desktop, tablet, and mobile viewports plus `@axe-core/playwright`. |
| `npm run lint` | Runs `scripts/lint.js` for syntax checks, `eval`/`document.write` bans, API key pattern checks, `console.log` bans, and cross-module import enforcement. |
| `npm run format` | Runs `scripts/format.js` to check line endings and file hygiene. |
| `npm audit` | Verifies dependency tree vulnerability count. |

## Test Coverage Breakdown

### Unit & Integration Suites (`52` test cases across `10` test files)

- `modules/grievance/tests/grievance.test.js`: input validation, department routing, priority multiplication, SLA breach detection, queue sorting, repeat hotspot clustering, burn-down math, local triage preview.
- `modules/planner/tests/planner.test.js`: subject validation, priority ordering, missed-day dynamic re-planning, zero daily-hour capacity handling, progress logging, `appEventBus` calendar integration.
- `modules/attendance/tests/attendance.test.js`: count validation, 0-class and exact-75% boundary cases, skip allowance, consecutive recovery count, risk ranking.
- `modules/calendar/tests/calendar.test.js`: leap-year/invalid calendar date rejection (`2026-02-30`), duplicate detection, exam clash checks across month/year boundaries, nearest-free-day search, rolling 7-day crunch scoring.
- `modules/attendance-overview/tests/attendance-overview.test.js`: deterministic 48-student anonymized cohort verification, empty/invalid record handling, risk filtering, CSV formula-injection neutralization (`=`, `+`, `-`, `@`).
- `modules/analytics/tests/analytics.test.js`: empty-queue score (`100 Healthy`), penalty caps, 7-day trend series, category breakdowns.
- `shared/tests/shared.test.js`, `shared/tests/event-bus.test.js`, `shared/tests/api-and-security.test.js`, `shared/tests/server-integration.test.js`:
  - `escapeHtml` neutralization (including `& < > " '` and backticks inside attributes).
  - Rate limiter window & reset behavior, `validateAiRequest` task bounds, Gemini timeout/429/malformed JSON/prompt-injection fallback.
  - Exact CSP parity between `shared/config.js` (`dev-server.js`) and `vercel.json`.
  - Live HTTP smoke test against `dev-server.js`: `GET /` `200`, all assets referenced by `index.html` `200`, `GET /api/health` `200`, and `POST /api/ai` `200`/`400`/`413`/`405`.

### Browser E2E & Accessibility (`tests/e2e/campuspulse.spec.js`)

1. **Role Switch Concurrency & Focus:** Rapid toggling settles cleanly on latest role, updates nav tabs, sets `data-role`, and moves focus cleanly to the module `<h1>`.
2. **Sidebar / Top Bar Layout Parity:** Measures brand-to-role-switch alignment at `1440x900` and `360x800`, asserting `<= 1 px` height/gap difference between Student and Admin modes and verifying `ADMIN MODE` is visually and programmatically hidden (`aria-hidden="true"`, `visibility: hidden`) in Student mode.
3. **Micro-Interactions:** Ticket submission loading indicator + toast, admin queue status & note persistence, calendar publish toast + keyboard dismissal.
4. **Responsive Layout Matrix:** Sweeps `320, 360, 375, 390, 412, 480, 600, 768, 1024, 1440 px`, landscape `667x375`, and `200%` text zoom across every module in both roles, checking `scrollWidth <= innerWidth`, main content width, zero overlapping nav/content, `>= 44x44px` touch targets under `640px`, `>= 16px` input font sizes, and stacked mobile tables with preserved ARIA table roles.
5. **Accessibility Audit (`@axe-core/playwright`):** Runs full WCAG rule checks at `360px` across all Student and Admin views.
