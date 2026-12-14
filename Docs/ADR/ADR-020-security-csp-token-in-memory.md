# ADR-020: Security — CSP, access token in memory only, no secrets, local libraries, HTML-escape all user text

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M7 Platform (all modules) |
| Sources | DP §4.2, §11, §13.1, §13.2; FRD NFR-04 (adapted); Design/PaisaFlow-mockup.html (`esc`, CDN `<script>` tags) |

## Context

- The app holds personal financial data and a Google access token that can read and write the user's PaisaFlow Drive folder.
- There is no server, so all protection is in the browser and the hosting headers.
- The mockup loads Chart.js, jsPDF, AutoTable and ExcelJS from a CDN and renders HTML with template strings.
- The GIS script must be loaded from Google and cannot be bundled.

## Decision

1. Scope only `openid email profile drive.appdata`.
2. The access token lives in memory inside `auth/google.ts`; never in localStorage, IndexedDB, cookies, logs or the repo. Only `sub`, language and theme are kept in `localStorage['paisaflow-boot']`.
3. No client secret or write-capable key exists; the OAuth client id is public.
4. Libraries are bundled at pinned versions: the mockup's, except jsPDF and AutoTable (ADR-025) (Chart.js 4.4.1, jsPDF 4.2.1, jspdf-autotable 5.0.9, ExcelJS 4.4.0) and fonts in `fonts/`; no CDN.
5. CSP (LLD §9.2) sent as a host header with a `<meta>` fallback: `script-src 'self' https://accounts.google.com/gsi/client`; `connect-src` Google APIs only; `frame-src https://accounts.google.com`; `object-src 'none'`; `frame-ancestors 'none'`. Inline styles are allowed (OP-M7-9); inline scripts are not.
6. Every user or Drive value is passed through `esc()` before it enters HTML; remote records without a string `id` are dropped; a newer `schema` is never overwritten.
7. HTTPS only; the service worker never caches Google API responses.

## Consequences

- An injected script cannot run or send data to a foreign host.
- A stolen device with an open session exposes data (no app lock yet, DP Q3).
- `style-src 'unsafe-inline'` leaves a small CSS-injection surface until templates move to classes.
- Library updates are a deliberate version bump in `package.json` (`npm ci` in CI); Vite bundles them same-origin (ADR-024). Svelte `{value}` escapes text; `{@html}` only for trusted static markup.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Keep CDN scripts with SRI | Still a third-party dependency at runtime and offline; DP prefers bundling. |
| Store the token in localStorage to avoid re-prompts | Readable by any injected script; DP §13.2 forbids it. |
| Templating with automatic escaping (framework) | Rewrite of the mockup; `esc()` with tests is enough. |
