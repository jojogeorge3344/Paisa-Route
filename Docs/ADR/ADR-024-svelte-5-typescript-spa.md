# ADR-024: Svelte 5 + TypeScript SPA built with Vite

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 14 December 2026 |
| Scope | System (all modules) |
| Supersedes | ADR-003 |
| Amends | ADR-021 (Pages publishes a build), ADR-022 (Vite builds, not only serves), ADR-013/014/020 (libraries come from npm, not `assets/vendor/`) |
| Sources | Owner decision, 14 December 2026 |

## Context

ADR-003 chose plain JavaScript with hand-written rendering. The app needs about 10 screens with forms, instant re-render on language and theme change (LNG-02), a live sync chip and budget alerts. Only the login screen was built, so switching was cheapest now. Money, the sync merge and Drive data need compile-time checks.

## Decision

- **Svelte 5** (runes: `$state`, `$derived`, `$props`) for `views/*` and `ui/*` as `.svelte` components; `App.svelte` is the shell.
- **TypeScript** (`strict`) for everything else: `main.ts`, `config.ts`, `auth/`, `store/`, `domain/`, `export/`, `i18n/`. Type check with `npm run check` (`svelte-check`, TypeScript 6 until svelte-check supports TypeScript 7.1+).
- **Vite** builds to `dist/` with `base: './'` (relative paths). **GitHub Actions** (`.github/workflows/pages.yml`) type-checks, unit-tests, builds and publishes `dist/` to Pages. Repo Settings › Pages › Source must be **GitHub Actions**.
- Libraries (Chart.js, jsPDF + AutoTable, ExcelJS) are **npm dependencies**, loaded lazily with dynamic `import()`. Vite emits them as same-origin chunks, so the CSP `script-src 'self'` still holds and there is no CDN.
- Unchanged: the layers and dependency rule (DP §10), hash routing, the mockup design tokens in `ui/theme.css` (DP §9), pure `domain/*` functions, IndexedDB and Drive sync.
- No SvelteKit: no server rendering is needed for a static, local-first app.

## Consequences

- Rendering is reactive: state changes re-render only what depends on them. M7's `render()` loop becomes `App.svelte` reading a route `$state`; Chart.js instances are destroyed in each component's teardown.
- Svelte escapes text by default (`{value}`); `{@html}` is allowed only for trusted, static markup (ADR-020).
- A build step now exists: the repo root is no longer what Pages serves. Static files that must be copied as-is (`manifest.webmanifest`, `sw.js`, `privacy.html`, `delete-account.html`, `.well-known/`) go in `public/`.
- Bundle for phase 1 (Svelte runtime + login): 16 KB JS gzipped.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Keep vanilla JS (ADR-003) | Hand-written re-render for 10 screens, 6 languages and live sync state |
| React + TypeScript | Larger runtime on low-end Android; more code for forms. Better only if hiring/team size dominates |
| Vue 3 + TypeScript | Close second; Svelte ships less JavaScript |
| SvelteKit | Server rendering and routing not needed; static adapter adds complexity |
