# Design: M7 Platform, Storage & Sync

## Context

See proposal.md (Why). Detailed design is [Docs/LLD/M7-LLD.md](../../../Docs/LLD/M7-LLD.md); this file records only the files, reuse, contracts and decisions that shape the work. Full analysis: [.paisaflow/m7/02-architecture.md](../../../.paisaflow/m7/02-architecture.md). Current `src/` has only phase-1 login (`config.ts` with `GOOGLE_CLIENT_ID`/`DRIVE_SCOPE`/`SCOPES`, `main.ts` mount only, `App.svelte`, `ui/theme.css`); `index.html` already has the ADR-021 CSP meta.

## Goals / Non-Goals

**Goals:** the M7-LLD §7 contracts, verbatim names, so M1–M6 build on them; `tests/e2e/login.spec.ts` stays green unchanged.

**Non-Goals:** full M1 token client (M1 Task 4), M6 `SEED_TYPES` cross-check (M6 Task 1), Chart.js theming (M2), translation of new keys (D-01).

## Files touched (ADR-024 layer layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `package.json`, `package-lock.json` | Modify: dev `fake-indexeddb`, `jsdom` | M7 |
| `src/config.ts` + `config.test.ts` | Modify / Create | M7 |
| `src/store/local.ts` + `local.test.ts` (types `Rec`, `Entry`, `Meta`, `Profile`, `Prefs`, `MetaList`, `Boot`, `Device`) | Create | M7 |
| `src/store/drive.ts`, `drive.test.ts`, `drive.fake.ts` (test helper, never imported by app code) | Create | M7 |
| `src/store/sync.ts`, `sync.test.ts`, `sync.int.test.ts` | Create | M7 |
| `src/i18n/dict.ts`, `translate.ts`, `translate.test.ts` | Create | M7 |
| `src/ui/ui.ts`, `Toast`, `ConfirmDialog`, `SyncChip`, `EmptyState`, `Pill`, `StepIndicator`, `Shell`, `Placeholder` `.svelte`, `ui.test.ts`; `theme.css` | Create / Modify | M7 |
| `src/main.ts`, `main.test.ts`, `src/App.svelte` | Modify / Create | M7 |
| `src/auth/google.ts`, `google.test.ts` | Modify (minimal `ensureToken`, `invalidateToken`) | M1 (D-04, D-12) |
| `src/domain/onboarding.ts`, `onboarding.test.ts` | Create (`onboardingStep` only) | M1 (D-12) |
| `public/sw.js`, `public/manifest.webmanifest`, `public/icons/*`, `scripts/make-icons.mjs` | Create | M7 |
| `vite.config.ts` (`closeBundle` stamps the build time into `dist/sw.js`), `index.html` (manifest link; root `<div id="app">`) | Modify | M7 |
| `tests/e2e/M7-shell.spec.ts` | Create | M7 |
| `Docs/LLD/M7-LLD.md` §1, `Docs/Development-Plan/Decisions.md` | Modify (Task 14, D-01) | M7 |

Not created: `assetlinks.json`, `_headers`, `vercel.json`, `privacy.html`, `delete-account.html`, bundled fonts (ADR-021, D-11). No `BE/`, `FE/`, `UnitTests/`, `Playwright/` folders; no backend (ADR-023).

## Reused code

- `auth/google.ts`: `initAuth`, `request`, `hasGrantedAllScopes` for `ensureToken`; `authState()` for the guard; `signOut()` for the shell.
- `views/Login.svelte` (M1) used as is via `onSignedIn`.
- `google.test.ts` `fakeGis` / `freshAuth` and `login.spec.ts` `FAKE_GIS` patterns for the token tests and `M7-shell.spec.ts`.
- `Design/PaisaFlow-mockup.html`: dictionary `R` array (lines 217–824), `canon`, `esc`, shell/sidebar/chip/dialog/toast CSS. Copied, not rewritten.
- Platform: `indexedDB`, `crypto.randomUUID`, `Intl`, `fetch`, `matchMedia`. No runtime dependencies added.

## Contracts

- **Provided** (Overall LLD §7, names verbatim): `store/local.ts`, `store/sync.ts`, `i18n/translate.ts`, `ui/ui.ts` + components, `main.ts` (`go`, `render`, `currentRoute`, `guard`, `onRender`). Additions not in LLD §1: `saveDevice`, `setLangLocal`, `onRender` (added to LLD §1 in Task 14); `t(text, vars?, lang?)` (D-14); `removeAll({interactive?})` (D-05).
- **Consumed**: M1 `ensureToken({interactive}) → Promise<string | null>` (module LLD wins over Overall §7 "rejects"; sync treats both null and rejection as `token`), `invalidateToken()`, `onboardingStep(meta)`, `signIn`, `signOut`, `authState`. M6 `SEED_TYPES`/`SEED_CATEGORIES` not yet present: `SEED_IDS` is hard-coded from M6-LLD §2.2.

## Decisions

- **ADRs applied:** ADR-001 (Drive `appDataFolder`), 002 (local-first), 005 (PWA), 006 (token in memory), 007 (DB per sub), 008 (onboarding from meta, no empty meta upload), 011 (year files), 012 (`insertIfAbsent`), 015 (fixed seed ids), 016/017 (merge reuse, `removeAll`), 018 (LWW + tombstones), 019 (i18n), 020 (CSP, `esc`), 021 (GitHub Pages relative paths), 022 (tests), 024 (Svelte 5, strict TS).
- **Relative PWA paths** `./sw.js`, `./#dashboard`, `./` (D-07) over LLD absolute paths: the site is served under `/Paisa-Route/`.
- **Cache strategy** (D-08): precache shell + icons + manifest, runtime-cache other same-origin GETs, instead of precaching Vite hashed names. A small `closeBundle` hook in `vite.config.ts` stamps the build time into `dist/sw.js` (Vite `define` does not reach `public/`), so every deploy changes the worker's bytes and browsers install the update.
- **SW only in production** (`import.meta.env.PROD`) so it cannot intercept `page.route` in e2e or cache dev modules.
- **Helpers in `src/ui/ui.ts`** (D-13), not `.svelte` exports.
- **System font stack; icons generated** from the mockup mark by `scripts/make-icons.mjs` (D-11).
- **English-only new keys** shipped; untranslated keys recorded in the Translation backlog (D-01).
- **Corrupt download = 5xx** (failed), never an empty remote: an empty remote would overwrite Drive.
- **Shell Sign out deviates from plan Task 12 wording** (architecture risk 6): phase-1 `signOut()` leaves `boot.sub` set, so the guard would bounce `#login` back to `#dashboard`. The handler runs `sync.stop()`, `local.close()`, `local.clearBootSub()`, `signOut()`, then `go('#login')`, marked `shortcut: M1 Task 4 moves this into auth signOut()`. Rule source: M1-LLD signOut, WF-07, OP-M7-12.
- **`setLang` gets `toast` and `render` injected** by `main.ts` to avoid a `translate.ts` → `main.ts` import cycle.

## Risks / Trade-offs

- [Node `navigator.onLine` is undefined in Vitest, so sync reads offline] → `makeDevice()` stubs `navigator` with `onLine: true`.
- [Fake timers stall fake-indexeddb] → `toFake: ['setTimeout','clearTimeout','setInterval','clearInterval','Date']`.
- [`local.ts` ↔ `sync.ts` import cycle] → no top-level calls in either module.
- [E2E first boot has an empty IndexedDB, so the guard first sees `#welcome`] → assert the final URL with auto-wait, or seed IndexedDB in `addInitScript`.
- [Minimal `ensureToken` shares GIS `pending` with `signIn`; offline `initAuth` rejects after 10 s] → wrap to `null`, never call while sign-in is pending.
- [`translateDOM` on Svelte-owned nodes is overwritten on update] → `t()` in templates is primary; `translateDOM` is a fallback pass.
- [`{#key}` on lang/theme remounts views and loses unsaved form state] → accepted (LLD §3.4).
- Manual-only QA: TC-M7-P09 (TWA, blocked by ADR-021), P10 (4G cold start); partial automation of P06, P08, P11, N07, N11 (see plan Task 14 table).

## Migration Plan

No data migration: no user data exists yet. Rollback is a revert of the branch; `login.spec.ts` guards the phase-1 path.
