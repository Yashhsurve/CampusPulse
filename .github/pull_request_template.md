## Summary
Describe what changed and why.

## Checks Completed
- [ ] `npm run lint` passes (zero cross-module imports, zero unsafe DOM sinks)
- [ ] `npm run format` passes
- [ ] `npm test` passes (all unit & integration checks)
- [ ] `npm run test:e2e` passes (Playwright layout + `@axe-core/playwright` zero violations)
- [ ] Strict CSP preserved (no inline `style=` attributes, no inline scripts)
- [ ] Zero new packages added to runtime `dependencies`
