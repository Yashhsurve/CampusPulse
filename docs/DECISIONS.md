# Architectural Decision Records (ADRs)

## ADR-001: Zero Runtime Dependencies in Browser and Serverless Code

- **Context:** Campus portals often ship heavy bundler toolchains and hundreds of npm packages, increasing cold-start latency, supply-chain surface area, and deployment fragility.
- **Decision:** Keep `dependencies` empty in `package.json`. Build the UI with native ES Modules, vanilla JavaScript, semantic HTML5, and layered CSS variables, and write serverless handlers directly for Node 20+ HTTP/Vercel runtime.
- **Consequences:** Zero production dependency vulnerabilities (`npm audit`), instant static serving via `dev-server.js` or Vercel CDN, and a full automated unit test suite running in ~350 ms via native `node --test`. `devDependencies` remain strictly limited to Playwright and axe-core for CI browser verification.

## ADR-002: Hybrid Intelligence ("AI Proposes, Code Verifies")

- **Context:** Relying solely on an LLM for campus grievance routing or attendance advice risks hallucinations, inconsistent SLAs, and outages when an API key is missing or rate-limited.
- **Decision:** Limit Gemini AI to unstructured classification (`category`, `urgency`, `sentiment`), study encouragement tips, analytics executive summaries, and policy Q&A. Keep department routing, safety risk multipliers, repeat counts, SLA targets, priority scores, attendance skip/recovery math, and campus health scores 100% deterministic in pure functions.
- **Consequences:** All quantitative decisions are auditable, repeatable, covered by unit tests, and continue operating seamlessly offline or under API quota exhaustion via `classifyGrievanceByRules`.

## ADR-003: Strict Module Isolation via Shared Storage and Event Bus

- **Context:** Combining student workflows (Grievances, Study Planner, Attendance) and admin workflows (Triage Queue, Academic Calendar, Attendance Overview, Analytics) in a single app risks spaghetti cross-imports.
- **Decision:** Prohibit direct imports between `modules/*`. Allow imports only from `shared/*`, and coordinate cross-module updates (such as publishing academic calendar exams into the student study plan) through `shared/event-bus.js` and `shared/storage.js`. Enforce this rule in CI with `scripts/lint.js`.
- **Consequences:** Each module can be tested, replaced, or audited independently with zero circular dependency graphs.

## ADR-004: Role-Scoped Dual Theme Using CSS Custom Properties and `data-role`

- **Context:** Switching between Student and Admin roles must make mode boundaries unmistakable without duplicating stylesheets or risking accidental mode confusion.
- **Decision:** Store the active role (`student` | `admin`) on `document.documentElement.dataset.role`. Default theme uses deep navy + amber (`#D97706`) accent; `[data-role="admin"]` overrides CSS accent tokens to deep teal (`#0E7490` on light surfaces) and displays an `ADMIN MODE` badge inside the same CSS grid cell (`grid-area: 1 / 1`) as the `Operations Suite` subtitle.
- **Consequences:** Role transitions cross-fade smoothly with zero vertical layout shift (`<=1 px` height/gap difference between Student and Admin modes) and `aria-hidden` synchronization keeps `ADMIN MODE` hidden from assistive technology in Student mode.

## ADR-005: Single-Column Mobile Flex Shell with Fixed Bottom Tab Bar

- **Context:** Early narrow-viewport layouts promoted `.sidebar-top` and `.sidebar-footer` via `display: contents` inside a CSS grid lacking matching `grid-template-areas`, collapsing main content below `480px`.
- **Decision:** Above `1024px`, render a two-column fixed-sidebar grid (`264px 1fr`). Below `1024px`, use a single-column flex shell (`flex-direction: column; min-width: 0`) where `.sidebar` acts as a normal sticky header block and `.nav-tabs` moves to a fixed bottom tab bar with short mobile labels (`.nav-label-short`) and full `aria-label` descriptions. Below `768px`, tables stack into accessible card rows (`role="table"`, `role="row"`, `role="cell"` preserved).
- **Consequences:** Zero horizontal overflow across `320px` to `1440px`, >= `44x44px` touch targets under `640px`, and zero content overlap.

## ADR-006: Deterministic Synthetic 48-Student Cohort (Privacy by Construction)

- **Context:** Admin attendance triage requires realistic distribution data across subjects without storing real student PII in the repository.
- **Decision:** Generate a deterministic 48-student cohort in `shared/seed.js` using modular arithmetic and roll numbers (`23BCS001`..`23BCS048`) without personal names, emails, or phone numbers.
- **Consequences:** Cohort averages, risk distributions, and CSV exports are reproducible across tests and screenshots while containing zero sensitive data.

## ADR-007: Unified CSP Definition Across Local Dev Server and Vercel

- **Context:** Drift between local development server headers and production `vercel.json` headers can hide CSP violations until deployment.
- **Decision:** Define `SECURITY_CSP` once in `shared/config.js`, apply it in `dev-server.js`, and enforce an automated unit test (`shared/tests/server-integration.test.js`) checking exact equality with `vercel.json`.
- **Consequences:** Local Playwright runs test against the exact CSP (`default-src 'self'; script-src 'self'; ...`, zero `unsafe-inline`) enforced in production.
