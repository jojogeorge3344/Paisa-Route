# Agent Guide — PaisaFlow

Instructions for AI coding agents working in this repo. Product overview: [project.md](project.md).

## Which document wins

1. **Module LLD** (`Docs/LLD/M<n>-LLD.md`) — function rules, pseudocode, exact messages, error handling. Wins over the Overall LLD.
2. **ADRs** (`Docs/ADR/`) — accepted decisions. Do not contradict them; propose a new ADR instead.
3. **Design Plan** (`Docs/Overall design plan/`) — storage, sync, auth, hosting. **Replaces every Supabase / table / RLS / admin mention in the BRD and FRD.**
4. **FRD / BRD** — screens, fields, validation, calculations, user messages (use the exact text).
5. **Mockup** (`Design/PaisaFlow-mockup.html`) — look and feel. Reuse its UI, but where the TDD open points (`OP-M*-*`) say "follow FRD", the mockup loses.

When docs disagree and no open point settles it, stop and ask. Do not invent user-facing wording; proposed texts are listed in the module LLDs.

## Before coding a module

Start at the index files — they list every document in the folder, its module and its status:

- `Docs/HLD/index.md`
- `Docs/LLD/index.md`
- `Docs/Test-Spec/index.md`
- `Docs/TDD/index.md`
- `Docs/ADR/index.md`
- `Docs/Testcase/README.md` (QA test cases; use the `MD/` files)

Use them to find the right file; don't guess file names. Then read, in order: `Docs/LLD/M<n>-LLD.md`, `Docs/Test-Spec/M<n>-Test-Spec.md`, the module's QA cases `Docs/Testcase/MD/M<n>-*-Testcases.md`, the module's open points in `Docs/TDD/PaisaFlow-Overall-TDD.md` §9, and the ADRs it cites. Cross-module function contracts are in `Docs/LLD/PaisaFlow-Overall-LLD.md` §7.

## Source layout and ownership

```text
index.html, manifest.webmanifest, sw.js, privacy.html, delete-account.html,
.well-known/assetlinks.json, .nojekyll (CSP in index.html meta, ADR-021) M7
src/main.js, src/config.js                                              M7
src/auth/google.js                                                      M1
src/store/local.js, drive.js, sync.js                                   M7
src/domain/validation.js, onboarding.js                                 M1
src/domain/dashboard.js                                                 M2
src/domain/budget.js                                                    M3
src/domain/entries.js, fixed.js                                         M4
src/domain/reports.js, src/export/pdf.js, excel.js                      M5
src/domain/settings.js, backup.js                                       M6
src/i18n/dict.js, translate.js, src/ui/components.js, theme.css         M7
src/views/login.js, onboarding.js (M1) · dashboard.js (M2) · budget.js (M3)
          tracker.js (M4) · reports.js (M5) · settings/*.js (M6)
```

## Hard rules (Overall LLD §3)

- **L1** `views/*` render and read input only. They call `domain/*` and `store/local.js`. Never `store/drive.js` or `fetch`.
- **L2** `domain/*` is pure: data in, data out. No DOM, no IndexedDB, no network.
- **L3** Only `store/sync.js` talks to Drive, via `store/drive.js`, with a token from `auth/google.js` `ensureToken()`.
- **L4** Every write goes through `store/local.js`, which stamps `updatedAt` + `deviceId` and queues the outbox. Only `applyMerged` and `insertIfAbsent` skip restamping.
- **L5** All visible text goes through `t()`; all user text inserted into HTML goes through `esc()`.
- **L6** Money is whole rupees (integers). Months `YYYY-MM`, dates `YYYY-MM-DD`, local time.

## Data rules

- Every list record has `id`, `updatedAt`, `deviceId`, `deleted`. Never hard-delete: write a tombstone.
- Use the fixed ids: seeds `t-exp`… / `c-rent`… (M6 `SEED_TYPES`, `SEED_CATEGORIES`), budgets `b-YYYY-MM`, auto-posted fixed entries `e-fix-<fixedId>-<YYYY-MM>`. User-created: `t-<uuid>`, `c-<uuid>`, entries random uuid.
- Loan status is stored as `open` | `settled`; display Pending / Overdue / Settled. Map a stray `pending` to `open`.
- Moving an entry to another year = tombstone under the old id + copy under a new id (`local.moveEntry`).
- Shared constants live in `src/config.js` (`SCOPES`, `DEBOUNCE_MS` 3000, `PULL_MS` 300000, `BACKOFF_MS`, `TOMBSTONE_TTL_MS` 90 days, `ALERT_PCT` 80, `TREND_MAX_DAYS` 400). Don't hard-code them elsewhere.

## Security (ADR-006, ADR-020)

- Access token in memory only — never `localStorage`, cookies, IndexedDB or the repo.
- No client secret, no server key. The OAuth Client ID is public and may be committed.
- Scope is only `openid email profile drive.appdata`. Never request broader Drive scopes.
- Bundle third-party libraries locally; keep the CSP strict for scripts.
- No email/password, demo users or `demo1234` in production code (OP-M1-1; build check greps for them).

## Testing (test-first)

- Write the unit test before the function; it must fail first.
- Unit tests target `domain/*` and sync pure functions — no network, fixed clock (today = 2026-12-13).
- Integration tests: `fake-indexeddb`, mock Drive (the five Drive REST calls, can inject 401/403/404/429/500/network errors), fake `auth/google.js`.
- No test calls real Google APIs.
- IDs: `TC-M<n>-0xx` unit, `1xx` integration, `2xx` manual, `TC-SYS-nnn` system. Use the IDs from the Test Spec.
- QA test cases (positive/negative, end to end) are in `Docs/Testcase/MD/` — one file per module, IDs `TC-M<n>-Pnn` / `TC-M<n>-Nnn` (never clash with Test-Spec ids).
- Traceability: each QA case's **Spec Ref** column links it to Test-Spec ids (`TC-M<n>-nnn`), FRD/BRD ids (e.g. `AUTH-02`, `ONB-03`, `FRD §4.2`), open points (`OP-M*-*`) and ADRs. Chain: BRD/FRD id → Test-Spec `TC-M<n>-nnn` → QA `TC-M<n>-Pnn/Nnn`.
- When a change alters behaviour, a message or a rule covered by a QA case, update that case's Expected Result and Spec Ref in the module's MD file in the same change. A new FRD rule needs at least one positive and one negative QA case.
- Test runner is not chosen yet (OP-T-1). Ask before picking one.

## Working conventions

- Keep the mockup's design tokens and components (Design Plan §9) — don't restyle.
- New user-facing strings must be added to the dictionary for all 6 languages (ml, en, hi, kn, ta, de).
- When code changes a contract, update the module LLD and, if needed, the Overall LLD §7 in the same change.
- A new architectural decision gets a new `Docs/ADR/ADR-0NN-kebab-title.md` and a row in `Docs/ADR/index.md`.
- Don't commit tokens, `.env` files or signing keys.
