# Changelog

All notable changes to CampusPulse are documented in this file.

## [1.0.0] - 2026-12-08

### Added
- Student Operations Suite (`student` role):
  - **Grievances (`modules/grievance`):** AI-assisted category/urgency/sentiment proposal via `POST /api/ai`, live deterministic triage preview, SLA countdown, repeat-location clustering, and status filter tabs.
  - **Study Plan (`modules/planner`):** Priority-weighted exam and deadline scheduler (`computeSubjectPriority`), missed-day rebalancing, progress tracking, and `calendar:published` event-bus synchronization.
  - **Attendance Guard (`modules/attendance`):** Configurable target percentage (`50%-95%`, `75%` default), safe skip calculation, and consecutive classes-to-recover simulator.
- Admin Operations Suite (`admin` role):
  - **Triage Queue:** Deterministic priority sorting (SLA breach state -> priority score -> age), repeat-hotspot table, inline status & note updates.
  - **Academic Calendar (`modules/calendar`):** Event validation with real calendar date checks, duplicate prevention, exam clash detection, rolling 7-day crunch-week alerts, nearest-free-day suggestions, and publishing via `appEventBus`.
  - **Attendance Overview (`modules/attendance-overview`):** Reproducible 48-student anonymized synthetic cohort, lowest-average subject ranking, and formula-injection-safe CSV roster export.
  - **Campus Analytics (`modules/analytics`):** Deterministic Campus Health Score (`0-100`) penalty model, 7-day opened vs resolved chart, category SLA breakdown, and optional AI executive summary.
- Security & Polish:
  - Unified strict CSP (`SECURITY_CSP` in `shared/config.js`) synced with `vercel.json`.
  - IP sliding-window rate limiter, 10-minute bounded AI cache, and automatic rule-based fallback.
  - Smooth CSS-only role cross-fade (`#D97706` amber student accent <-> `#0E7490` teal admin accent) with identical sidebar/top-bar alignment and reduced-motion support.
  - Full mobile and tablet responsive shell (`320px-1440px`), stacked mobile tables with preserved ARIA roles, >= `44x44px` touch targets, `52` Node tests (`94.03%` line coverage), and Playwright + axe-core E2E suite.
