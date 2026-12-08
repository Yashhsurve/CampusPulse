# Security Policy

## Supported Versions

Security fixes apply to the `main` branch (`v1.0.0`).

## Reporting a Vulnerability

Please do not open a public GitHub issue for security vulnerabilities, exposed credentials, CSP bypasses, or XSS bugs.

Instead:
1. Open a GitHub Private Security Advisory on this repository (Security -> Advisories -> New draft security advisory), or contact the repository maintainer directly.
2. Include reproduction steps, affected files or endpoints, and potential impact.
3. Allow reasonable time for triage and a fix before public disclosure.

## Built-In Security Invariants

Contributors and maintainers enforce these baseline invariants in CI:
- Zero runtime npm dependencies (`dependencies` remains empty in `package.json`).
- Strict Content-Security-Policy (`SECURITY_CSP` in `shared/config.js`, matched identically in `vercel.json`): no inline `<script>`, no inline `style=` attributes, no `eval` or `document.write`.
- All user-provided strings rendered in HTML or HTML attributes must pass through `escapeHtml`.
- All AI responses from `POST /api/ai` are treated as untrusted text and never override deterministic SLA, safety, or priority math.
- `.env` and API keys are never committed or logged; `/api/health` exposes only `aiMode: "gemini" | "fallback"`.
