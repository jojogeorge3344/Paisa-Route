# ADR-022: Vitest for unit and integration tests, Playwright for E2E

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 14 December 2026 |
| Scope | System |
| Closes | OP-T-1 |
| Sources | Overall Test Spec §2, §6, OP-T-1; owner decision |

## Context

The Test Spec plans 207 unit and 98 integration cases, test-first, plus 10 E2E journeys run by hand. OP-T-1 left the runner open.

## Decision

- **Vitest** runs unit and integration tests: `src/**/*.test.ts`, next to the code. `npm test`.
- **Playwright** runs E2E journeys in `tests/e2e/` against the Vite dev server on port 5173, at 1920 px and 360 px. `npm run e2e`.
- Google sign-in and Drive are **always faked**: `vi.stubGlobal` in Vitest, `page.route` in Playwright. No test calls real Google.
- **Vite** is the dev server and build (ADR-024). Type check with `npm run check`.
- Backend tests use **pytest** (ADR-023).

## Consequences

- One runner for unit and integration; `fake-indexeddb` is added when `store/local.ts` lands (phase 2).
- Only Chromium is installed. Firefox/WebKit projects and the browser versions are added with OP-T-2.
- Screen-reader and real-Safari checks (TC-SYS-005, TC-SYS-008) stay manual.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| `node:test` | No fake timers/module mocks to match Vitest; no gain once Vite is used |
| Jest | ES modules support still needs extra config |
| Cypress | Single-tab model and heavier install; Playwright covers mobile widths and several engines |
