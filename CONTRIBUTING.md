# Contributing to CampusPulse

Thank you for helping improve CampusPulse.

## Architecture Rules

1. **Zero Runtime Dependencies:** Do not add packages to `dependencies` in `package.json`. Browser code runs directly with native ES Modules; server handlers run directly on Node 20+.
2. **Module Isolation:** Files inside `modules/<name>/` must never import from another `modules/<other>/` folder. Share constants and helpers via `shared/` and coordinate cross-module state changes via `shared/storage.js` and `shared/event-bus.js`.
3. **Pure Logic First:** Keep domain rules in `modules/<name>/logic/*-logic.js` free of DOM access so they execute cleanly under `node --test`.
4. **CSP & Output Safety:** Never add inline `<script>` tags, inline `style=` attributes, `eval`, or `document.write`. Escape all dynamic strings rendered via HTML templates with `escapeHtml`.

## Local Development Workflow

```bash
git clone https://github.com/yashsurve/CampusPulse.git
cd CampusPulse
npm install
npm start
```

Before opening a pull request, verify:

```bash
npm run lint
npm run format
npm run test:coverage
npm run test:e2e
```

## Pull Request Expectations

- Add or update unit tests in `modules/*/tests/` or `shared/tests/` for every new rule or bug fix.
- Update Playwright assertions in `tests/e2e/campuspulse.spec.js` if UI layout, role switching, or navigation behavior changes.
- Keep commit messages focused and imperative (for example, `fix: handle leap-year rollover in calendar workload`).
