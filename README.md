# CampusPulse

CampusPulse is a modular, deployable smart-campus operations and academic planning web application combining **grievance triage**, **study & exam planning**, **75% attendance risk tracking**, and **admin campus health analytics**.

## Problem Statement

- **Students** struggle with slow, opaque complaint resolution, poor exam preparation prioritization, and unexpected attendance shortages below the 75% threshold.
- **Administrators** lack structured triage queues, repeat-issue hotspot visibility, and real-time operational health metrics to prioritize limited campus maintenance teams.

## Architecture

CampusPulse follows an **"AI proposes, code verifies"** architecture:
- **Gemini AI (Server-only)** handles unstructured classification (`category`, `urgency`, `sentiment`) and concise operational/study explanations, with compact prompts and in-memory TTL caching.
- **Deterministic Pure Logic Modules** handle department routing, safety risk multipliers, priority scoring (`urgency * safetyRisk * repeatCount`), SLA breach detection, priority study scheduling, missed-day re-planning, 75% attendance calculations, and the Campus Health Score.
- **Rule-Based Fallback** activates automatically whenever `GEMINI_API_KEY` is missing, rate-limited, or the upstream API fails.

```text
+---------------------------------------------------------------+
|                Browser (Static HTML / CSS / ES Modules)       |
|  Role Switch (Student / Admin) | localStorage Persistence     |
|  Modules:                                                     |
|   - /modules/grievance/{logic, ui, tests}                     |
|   - /modules/planner/{logic, ui, tests}                       |
|   - /modules/attendance/{logic, ui, tests}                    |
|   - /modules/analytics/{logic, ui, tests}                     |
+------------------------------+--------------------------------+
                               | POST /api/ai (JSON)
                               v
+---------------------------------------------------------------+
|               Vercel Serverless Functions (/api)              |
|  1. Rate Limiter (25 req/min per IP)                          |
|  2. Input Validation & Sanitization (length limits, control   |
|     character stripping, schema check)                        |
|  3. Shared AI Service -> TTL Cache -> Gemini REST API         |
|                       -> Deterministic Rule-Based Fallback    |
+---------------------------------------------------------------+
```

## Setup & Deployment

### Local Development (Static + Serverless API)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Optionally add your `GEMINI_API_KEY` inside `.env` (never commit `.env`). Without a key, CampusPulse runs cleanly in deterministic **Rule Fallback** mode.
3. Start the built-in local dev server (serves the frontend and `/api/*` handlers):
   ```bash
   npm run dev
   ```
   Then open `http://localhost:3000`. (Alternatively, `vercel dev` also works if you have the Vercel CLI installed.)

### Deploy to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in Vercel (Framework Preset: **Other**, Build Command: none, Output Directory: `.`).
3. Add `GEMINI_API_KEY` (optional) in **Project Settings -> Environment Variables**.
4. Deploy. Security headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`) are configured in `vercel.json`.

## Running Tests

CampusPulse uses Node's built-in test runner (`node --test`) with zero external test dependencies.

```bash
# Run all unit tests across shared services and all modules
npm test

# Run phase-specific suites
npm run test:phase1
npm run test:phase2
npm run test:phase3
```

## Current Scope & Limitations

- **Implemented (Phases 0-3 + Admin Suite):** Shared shell with Student/Admin themes (`data-role`), role switching, seed data + `localStorage` persistence, decoupled event bus (`/shared/event-bus.js`), rate-limited & cached `/api/ai` service with fallback, Grievance Triage (with SLA burn-down bar, live local preview, KPI filters, quick location chips), Study & Exam Planner (listening to admin-published calendar events), Attendance Guard (75% rule), Admin Academic Calendar (clash detection, rolling 7-day workload & crunch-week detection, publish flow), Admin Attendance Overview (48-student deterministic cohort, formula-safe CSV export, AI reminder draft preview), and Admin Analytics.
- **Demo Role Toggle (Not Real Authentication):** The Student/Admin role switch is a client-side demo perspective toggle stored in `localStorage` (`data-role`), not real authentication or server-enforced authorization.
- **Planned (Phase 4):** Room/Lab Booking with conflict detection and Grounded Ask Campus Assistant.
- **Persistence:** By design, there is no database; demo data is seeded in the browser and user edits persist per browser in `localStorage` (resettable via **Reset Demo Data**).
- **In-Memory Rate Limit & Cache:** Serverless rate limiting and AI response caching are per-instance in memory and reset on cold starts.
