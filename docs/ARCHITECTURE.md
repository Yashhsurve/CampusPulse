# CampusPulse Architecture

CampusPulse uses a modular, zero-runtime-dependency web architecture structured around strict isolation between independent domain modules, shared deterministic rules, and a minimal Vercel-compatible serverless API boundary.

## System Topology

```mermaid
flowchart LR
  UI["Browser UI (index.html + styles.css + app.js)"] --> Bus["shared/event-bus.js (Pub/Sub)"]
  UI --> Store["shared/storage.js (localStorage)"]
  Bus --> ModGrv["modules/grievance"]
  Bus --> ModPlan["modules/planner"]
  Bus --> ModAtt["modules/attendance"]
  Bus --> ModCal["modules/calendar"]
  Bus --> ModCoh["modules/attendance-overview"]
  Bus --> ModAna["modules/analytics"]
  ModGrv --> Rules["shared/grievance-rules.js"]
  ModAna --> Rules
  ModGrv --> AiClient["shared/ai-client.js"]
  ModPlan --> AiClient
  ModAna --> AiClient
  AiClient -->|POST /api/ai| ApiAi["api/ai.js (Rate Limit + Validate)"]
  ApiAi --> Service["api/_lib/ai-service.js (Cache + Timeout)"]
  Service -->|GEMINI_API_KEY present| Gemini["Google Gemini API"]
  Service -->|No key or error/429| Rules
```

## Module Isolation Rules

Each feature folder under `modules/<name>/` separates pure business logic (`logic/*-logic.js`), DOM rendering (`ui/*-ui.js`), and unit tests (`tests/*.test.js`).

- Cross-module ES imports are forbidden and enforced automatically by `scripts/lint.js`.
- Modules communicate exclusively through two shared primitives:
  1. `shared/storage.js` for versioned `localStorage` persistence (`campuspulse_state_v1` by default) seeded via `shared/seed.js`.
  2. `shared/event-bus.js` (`appEventBus`) for decoupled notifications such as `calendar:published` and `grievance:changed`.

## Complaint Submission & Triage Flow

```mermaid
sequenceDiagram
  autonumber
  participant S as Student UI
  participant L as grievance-logic.js
  participant C as shared/ai-client.js
  participant API as POST /api/ai
  participant G as Gemini API / Rules Fallback
  participant Store as shared/storage.js
  participant A as Admin Triage UI

  S->>L: validateGrievanceInput(title, description, location)
  L-->>S: Clean strings or field error
  S->>C: classifyGrievance({ title, description, location })
  C->>API: JSON POST (<=16 KB)
  API->>API: Rate-limit check (25/min/IP) + validateAiRequest
  API->>G: Prompt with safety-delimited input (7000 ms timeout)
  G-->>API: { category, urgency, sentiment, reason, source }
  API-->>C: 200 JSON (cached 10 min, max 200 entries)
  C-->>S: AI proposal (falls back locally if offline)
  S->>L: createGrievanceRecord() + routeDepartment() + computeSafetyRisk() + getSlaTargetHours()
  L-->>Store: Save ticket with deterministic department, SLA, and priorityScore
  Store-->>A: Rendered in Admin Queue sorted by breach -> priorityScore -> age
```

## Shared Layer

| File | Responsibility |
| --- | --- |
| `shared/config.js` | Single source of truth for SLA hours, health score penalties, attendance thresholds, calendar weights, AI limits, and `SECURITY_CSP`. |
| `shared/grievance-rules.js` | Deterministic classifier fallback, department routing map, safety risk multiplier, repeat-ticket detection, priority calculation, and hotspot detection. |
| `shared/role.js` | Student/Admin role persistence (`student` / `admin`) and active-role state helper. |
| `shared/storage.js` | Schema-validated read/write/reset wrapper over browser storage with recovery from corrupt JSON. |
| `shared/event-bus.js` | In-memory Pub/Sub bus (`subscribe`, `publish`, `clear`). |
| `shared/seed.js` | Deterministic 10-ticket grievance seed, 5 student courses, 48-student anonymized cohort, and academic calendar events anchored to `referenceNow`. |
| `shared/utils.js` | `escapeHtml`, date ISO helpers, duration formatting, clamping, and numeric ID helpers. |
| `shared/ui-motion.js` | Subtle numeric count-up (`data-display` pseudo-element preserving real DOM text for AT) and reduced-motion utilities. |

## Security Boundaries

- **CSP Parity:** `SECURITY_CSP` in `shared/config.js` is used directly by `dev-server.js` and verified by unit test to match `vercel.json` byte-for-byte. Inline `script` and inline `style` attributes are disallowed.
- **Output Escaping:** Every user-controlled string injected into HTML or HTML attributes passes through `escapeHtml` (`&`, `<`, `>`, `"`, `'`, and `` ` ``).
- **CSV Injection Neutralization:** Cohort attendance exports prefix leading `=`, `+`, `-`, `@`, tab, or carriage-return characters with a single quote (`'`) before quoting.
- **Prompt Isolation:** `api/_lib/ai-service.js` strips control characters, fences user input inside explicit delimiters, enforces JSON schema outputs, and falls back deterministically if Gemini returns non-2xx, times out (`7000 ms`), or emits invalid JSON.
