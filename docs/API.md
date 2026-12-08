# CampusPulse Serverless API Reference

CampusPulse exposes two stateless HTTP endpoints compatible with Vercel Serverless Functions (`api/*.js`) and the local zero-dependency Node server (`dev-server.js`).

## Common Security & Cache Headers

Both `/api/*` endpoints serve `Cache-Control: no-store` in `vercel.json`, along with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict CSP headers on all routes.

---

## `GET /api/health`

Reports server readiness and whether a valid `GEMINI_API_KEY` environment variable is configured. Never exposes key values.

### Responses

- **200 OK**

```json
{
  "ok": true,
  "aiMode": "gemini"
}
```

When `GEMINI_API_KEY` is unset or equals the placeholder `"your_gemini_api_key_here"`:

```json
{
  "ok": true,
  "aiMode": "fallback"
}
```

- **405 Method Not Allowed** (any method other than `GET`; sets `Allow: GET`)

```json
{
  "error": "Method not allowed."
}
```

---

## `POST /api/ai`

Executes one of four bounded AI assistant tasks with rate limiting, payload validation, 10-minute response caching, and automatic deterministic fallback.

### Limits (`shared/config.js`)

| Limit | Value |
| --- | --- |
| Max request body size | `16384` bytes (`16 KB`) |
| IP rate limit | `25` requests per `60000 ms` sliding window |
| Cache TTL & capacity | `600000 ms` (10 min), max `200` entries |
| Upstream timeout | `7000 ms` |
| Max title length | `160` characters |
| Max description/text length | `1200` characters |
| Max location length | `120` characters |
| Max summary/context length | `2000` characters |

### Response Headers

- `X-RateLimit-Remaining`: Remaining quota for caller IP in current window.
- `X-RateLimit-Reset`: Epoch millisecond timestamp when the window resets.

### Request Schema

```json
{
  "task": "grievance_triage | study_tip | analytics_summary | campus_qa",
  "payload": {}
}
```

#### 1. `grievance_triage`

Requires `title` (>= 3 chars) or `description` (>= 5 chars).

```json
{
  "task": "grievance_triage",
  "payload": {
    "title": "Exposed sparking junction box near Block A stairwell",
    "description": "Corridor box sparks whenever lights switch on.",
    "location": "Nilgiri Hostel - Block A"
  }
}
```

**200 OK Example:**

```json
{
  "category": "Electrical & Safety",
  "urgency": 5,
  "sentiment": "Urgent",
  "reason": "Rule-based classification: Electrical & Safety (urgency 5/5).",
  "source": "fallback"
}
```

When Gemini responds successfully within timeout, `"source"` is `"gemini"`. Note that deterministic safety risk, repeat detection, department routing, priority score, and SLA target hours are computed separately in code regardless of `"source"`.

#### 2. `study_tip`

Requires non-empty `payload.summary` (<= 2000 chars).

```json
{
  "task": "study_tip",
  "payload": {
    "summary": "CS301 deadline in 4 days (10h left); CS302 exam in 8 days."
  }
}
```

**200 OK Example:** `{ "tip": "...", "source": "gemini | fallback" }`

#### 3. `analytics_summary`

Requires non-empty `payload.summary` (<= 2000 chars).

```json
{
  "task": "analytics_summary",
  "payload": {
    "summary": "7 active tickets, 3 SLA breaches, Health Score 45."
  }
}
```

**200 OK Example:** `{ "summary": "...", "source": "gemini | fallback" }`

#### 4. `campus_qa`

Requires `payload.question` (>= 3, <= 400 chars) and optional `payload.context` (<= 2000 chars).

```json
{
  "task": "campus_qa",
  "payload": {
    "question": "What is the minimum attendance policy?",
    "context": "Campus policies context"
  }
}
```

**200 OK Example:** `{ "answer": "...", "source": "gemini | fallback" }`

### Error Responses

| Status | Trigger | Body |
| --- | --- | --- |
| `400 Bad Request` | Invalid JSON, unsupported `task`, missing/short payload fields | `{ "error": "..." }` |
| `405 Method Not Allowed` | Method other than `POST` (`Allow: POST`) | `{ "error": "Method not allowed." }` |
| `413 Payload Too Large` | Request body exceeds `16 KB` | `{ "error": "Request payload too large." }` |
| `429 Too Many Requests` | Caller exceeds 25 requests in 60s | `{ "error": "Too many requests. Please wait a minute and try again." }` |
| `500 Internal Server Error` | Unhandled unexpected server failure (no stack trace leaked) | `{ "error": "Internal server error." }` |
