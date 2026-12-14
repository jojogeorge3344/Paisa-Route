# Development Plan — resolved decisions

Answers to every open question raised while writing the module plans. Basis follows `AGENT.md` precedence: module LLD > ADRs > Design Plan > FRD/BRD > mockup. Where no document fixes an answer, the decision picks the smallest option that keeps the rules (L1–L6, ADRs) and is marked **(proposed)** for business sign-off. Plans reference these ids (`D-xx`).

Decided 2026-12-14. Change a decision only by editing this file and the plans that cite it.

## Cross-cutting

| Id | Question (plans) | Decision | Basis |
|---|---|---|---|
| D-01 | New strings without ml/hi/kn/ta/de text (M7 4, M1 Q-1, M4 6, M2 3, M5 OQ-4, M6 2) | Ship. Add every new string to `src/i18n/dict.ts` as an English key; missing languages fall back to English through `t()`. Each module's final task adds its untranslated keys to the **Translation backlog** below. Translation is not a merge blocker. | ADR-019 (English key fallback); M7-TDD §2 puts translation content out of scope |
| D-02 | Texts the docs mark *(proposed)* or don't give (M1 Q-1, Q-5, M5 OQ-4, M6 2) | Ship the proposed texts as written in the module LLDs and keep phase-1 texts already in `Login.svelte`. List them under **Texts awaiting sign-off** below. Never invent a text when an LLD proposes one. | AGENT.md "proposed texts are listed in the module LLDs" |
| D-03 | `jsdom` for view and DOM tests (M7 3, M2 2) | Add `jsdom` as a dev dependency in M7 Task 7. Files that need a DOM opt in with `// @vitest-environment jsdom`; the default Vitest environment stays `node`. M5 needs none. | ADR-022 names Vitest and does not forbid an environment; dev-only, no runtime cost |
| D-04 | A module writing into a file another module owns (M7 6, M4 5) | Allowed when the plan names it and keeps to the owner's LLD signature. Ownership is about who designs the file, not who may first touch it. Recorded in `index.md` "Cross-module handoffs". | Build order (Overall LLD §7) forces it |
| D-05 | Module LLD signature differs from or is missing in Overall LLD §7 | Follow the module LLD. The task that ships the change updates its module LLD, and the module's final task updates Overall LLD §7 to match. | AGENT.md precedence |
| D-06 | `renderX(root, state)` names in older LLD §1 lists (M4 8, M5) | Build Svelte components per ADR-024; update the LLD §1 entry in the same task. | ADR-024 supersedes ADR-003 |

## M7 Platform, Storage & Sync

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-07 | Absolute `/sw.js`, `start_url /#dashboard`, `scope /` (OQ 1) | Use relative paths: `./sw.js`, `./#dashboard`, `./`. Update M7-LLD §3.2 and M7-HLD §7. | ADR-021 "all app paths are relative" (site is under `/Paisa-Route/`) |
| D-08 | Precache list vs Vite hashed names (OQ 2) | Precache the shell (`./`, `index.html`, manifest, icons); runtime-cache other same-origin GETs; cache name `paisaflow-<build time>`. No PWA plugin. | No ADR names a plugin; keeps offline start (G4) |
| D-09 | `jsdom` (OQ 3) | See D-03. | |
| D-10 | Translations (OQ 4) | See D-01. | |
| D-11 | Fonts and icons missing (OQ 5) | Fonts: system font stack now; bundled fonts are a later polish item. Icons: M7 Task 13 adds `public/icons/icon.svg` (the mockup's "₹" mark on the `#0B2FB8 → #3D7BFF` gradient, radius 12/38) and PNGs `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, rendered once by `scripts/make-icons.mjs` with Playwright (already installed) and committed. The manifest lists all three. | Chrome needs 192/512 PNG icons to install (G7); mockup `.logo` defines the mark |
| D-12 | M7 touching M1 files (OQ 6) | Allowed per D-04. M7 Task 8 creates `src/domain/onboarding.ts` with `onboardingStep` only and a minimal `ensureToken`/`invalidateToken`; M1 Tasks 2 and 4 complete them. | D-04 |
| D-13 | Helpers listed as exports of `ui/*.svelte` (OQ 7) | Put `esc`, `toast`, `confirmDialog`, `applyTheme`, `setTheme`, `ic` in `src/ui/ui.ts`; components stay in `.svelte`. Update M7-LLD §1. | Plain functions are not Svelte component exports under ADR-024 |
| D-14 | `t()` needs a language for the PDF (M5 OQ-1) | M7 Task 7 defines `t(text: string, vars?: Record<string, string \| number>, lang?: string): string`; `lang` defaults to `getLang()`. | Smallest change; M5-LLD §4.1 needs it |

## M3 Budget Planner

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-15 | `calcBudget` needs categories (OQ 1) | Add 4th parameter `categories`; update M3-LLD §3.5 (Task 4). | D-05; needs/wants depend on `grp`/`kind` |
| D-16 | Split ≠ 100 % warning text (OQ 2) | "Flexible split adds up to {n}% — make it 100%" (mockup). | FRD gives no text; mockup is the next source |
| D-17 | Salary normalisation (OQ 3) | Non-numeric or negative → `0`; decimals truncated to whole rupees. | L6 whole rupees |
| D-18 | Ready card "this session" (OQ 4) | In memory until reload; no `sessionStorage`. | Simplest reading of "session" in a SPA |

## M4 Financial Tracker

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-19 | `postDue` does I/O in `domain/fixed.ts` (OQ 1) | Keep in `fixed.ts` as the LLD and §7 say; it is the only impure export there, and all rules sit in pure `dueFixed`. Comment the exception in the file. | Module LLD and §7 both place it there |
| D-20 | `localToday()` undefined (OQ 2) | Export `localToday(): string` (`YYYY-MM-DD`, local time) from `src/domain/fixed.ts`. | L6 local dates |
| D-21 | `dueFixed` / `upcomingFixed` missing params (OQ 3) | Add trailing params as the plan states; update M4-LLD §4.4, §4.6. M2 uses the same signature. | D-05 |
| D-22 | `filterEntries` needs categories (OQ 4) | Add 3rd param `categories`. | D-05 |
| D-23 | Hooks into M7 files; "first pull done" (OQ 5) | M4 edits `main.ts`, `App.svelte`, `dict.ts` per D-04. Trigger `postDue` on the first local `change` after `sync.start()`, and on app open. | D-04; no extra M7 event needed |
| D-24 | Translations (OQ 6) | See D-01. | |
| D-25 | `loanTotals.nextDue` rule (OQ 7) | Earliest `due` among open loans with a due date; `null` if none. | Only sensible reading |
| D-26 | `renderTracker` (OQ 8) | See D-06. | |
| D-27 | "Uncategorised" before M6 (OQ 9) | Inline `t('Uncategorised')` in M4; M6 Task 1 replaces it with `catLabel`. | Build order |
| D-28 | E2E before M1 exists (OQ 10) | Seed IndexedDB and `paisaflow-boot` directly in Playwright; rely on M7's guard. Reuse one helper `tests/e2e/seed.ts` from M3 on. | ADR-022 fakes, no real Google |

## M6 Settings

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-29 | Backup tombstone without valid `date` (OQ 1) | Count as skipped in `parseBackup`. | No year file can hold it (M6-LLD §4.4) |
| D-30 | Failure toast text for IndexedDB delete/write (OQ 2) | **(proposed)** "Couldn't save. Try again." with the fixed **Try again** action. | M7-LLD §6.8 "view shows its own error"; FRD tone "Couldn't save — will retry" |

## M1 Auth & Onboarding

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-31 | Proposed error texts unsigned (Q-1) | Ship per D-01, D-02. | |
| D-32 | Set language without saving (Q-2) | `applyPrefs` calls M7 `setLangLocal(code)` (exported by M7 Task 7). | M7 plan exports it |
| D-33 | Boot theme `'auto'` (Q-3) | `newMeta` resolves `'auto'` with `deviceTheme()`; stored prefs hold only `light`/`dark`. | M7-LLD §7 |
| D-34 | TC-M1-205 `password` grep (Q-4) | Grep the app entry chunk and `src/`, not lazy library chunks. | The check targets app code |
| D-35 | Phase-1 NETWORK / GIS_LOAD texts (Q-5) | Keep them; add to M1-LLD proposed texts. See D-02. | Already shipped in phase 1 |
| D-36 | WRONG_ACCOUNT banner owner (Q-6) | M1 exports `onAuthState(fn)`. M1 Task 4 extends M7's sync chip: it subscribes to `onAuthState` and, on `error: 'WRONG_ACCOUNT'`, shows "Choose <email> to back up this account's data." Add `onAuthState` to Overall §7 (D-05). | M1-LLD §4.4 says the chip shows it |

## M2 Dashboard

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-37 | `loanState` owner (OQ 1) | M4 `entries.ts` owns it; `dashboard.ts` re-exports. | Overall §7 |
| D-38 | View-test harness (OQ 2) | See D-03. | |
| D-39 | Translations (OQ 3) | See D-01. | |
| D-40 | `loadedYears` source (OQ 4) | Current year (unless its Drive file has not synced on this device) ∪ years of local entries ∪ years ensured this session. | Uses only §7 functions |
| D-41 | Signature changes (OQ 5) | Accept `normFilter(f, today, meta)`, `insights` returning `{key, vars}` with injected `fmt`, numeric `budgetUsage.sub`; update M2-LLD §3. | L2 purity; D-05 |
| D-42 | Chart.js helper owner (M5 OQ-5) | M2 Task 9 puts the builder `chart(canvas, cfg)` (colours from CSS vars, `t()` labels, money ticks, reduced motion) in `src/ui/chart.ts`. Each view keeps its own registry and `destroyCharts()`. M5 imports `src/ui/chart.ts`. | One builder, no duplicate |

## M5 Reports

| Id | Question | Decision | Basis |
|---|---|---|---|
| D-43 | `t` with language (OQ-1) | See D-14. | |
| D-44 | German text the dictionary can't reach (OQ-2) | `highlights(model, fmtMoney, fmt = { t, ym, dow })` with English defaults; `makePdf` reformats dates with `Intl` `de-DE`. TC-M5-024 checks labels and month names. | L2; ADR-019 uses `Intl` for dates |
| D-45 | Highlight month format (OQ-3) | Short form "Dec 2026". | TC-M5-013 and mockup agree; QA case is the acceptance test |
| D-46 | OP-M5-6 texts (OQ-4) | See D-02. | |
| D-47 | Chart helper (OQ-5) | See D-42. | |
| D-48 | "Uncategorised" in PDF language (OQ-6) | PDF uses `t('Uncategorised', {}, pdfLang)` (D-14) when the category is missing. | Avoids `?????` in English PDF |

## Translation backlog

Each module's final task appends its untranslated keys here (key · module · languages missing).

| Key | Module | Missing |
|---|---|---|
| Saved to Google Drive | M7 | ml, hi, kn, ta, de |
| Saving… | M7 | ml, hi, kn, ta, de |
| Offline: changes saved on this phone | M7 | ml, hi, kn, ta, de |
| Tap to back up to Google Drive | M7 | ml, hi, kn, ta, de |
| Backup failed, retrying | M7 | ml, hi, kn, ta, de |
| Your Google Drive is full; backup paused | M7 | ml, hi, kn, ta, de |
| just now | M7 | ml, hi, kn, ta, de |
| {n} min ago | M7 | ml, hi, kn, ta, de |
| {n} h ago | M7 | ml, hi, kn, ta, de |
| Menu | M7 | ml, hi, kn, ta, de |
| Type {word} to confirm | M7 | ml, hi, kn, ta, de |
| Couldn't save. Try again. | M3 | ml, hi, kn, ta, de |
| Uncategorised | M4 | ml, hi, kn, ta, de |
| Entry added | M4 | ml, hi, kn, ta, de |
| Pick a date | M4 | ml, hi, kn, ta, de |
| Enter a name | M4 | ml, hi, kn, ta, de |
| Note can be up to 120 characters | M4 | ml, hi, kn, ta, de |
| Mark settled | M4 | ml, hi, kn, ta, de |
| Search | M4 | ml, hi, kn, ta, de |
| Delete fixed expense | M6 | ml, hi, kn, ta, de |
| Saved · added to the tracker: {n} | M6 | ml, hi, kn, ta, de |
| Delete “{name}”? Entries already added stay in your history; no new ones will be added. | M6 | ml, hi, kn, ta, de |
| Delete category “{name}”? | M6 | ml, hi, kn, ta, de |
| Entries using it will show as “Uncategorised”. | M6 | ml, hi, kn, ta, de |
| Delete type “{name}”? | M6 | ml, hi, kn, ta, de |
| “{name}” · categories: {n} · change their type first | M6 | ml, hi, kn, ta, de |
| Compact sidebar | M6 | ml, hi, kn, ta, de |
| Backup | M6 | ml, hi, kn, ta, de |
| Google Drive | M6 | ml, hi, kn, ta, de |
| Last backup | M6 | ml, hi, kn, ta, de |
| Not backed up yet | M6 | ml, hi, kn, ta, de |
| Back up now | M6 | ml, hi, kn, ta, de |
| Download a copy (JSON) | M6 | ml, hi, kn, ta, de |
| Restore from file | M6 | ml, hi, kn, ta, de |
| Backup file saved. | M6 | ml, hi, kn, ta, de |
| Backup file saved. Older years not on this device are missing. | M6 | ml, hi, kn, ta, de |
| This file is not a PaisaFlow backup | M6 | ml, hi, kn, ta, de |
| This backup belongs to a different Google account | M6 | ml, hi, kn, ta, de |
| Add back anything missing from this backup of {date}? Newer changes are kept. | M6 | ml, hi, kn, ta, de |
| {k} damaged records will be skipped. | M6 | ml, hi, kn, ta, de |
| Backup restored: {n} entries | M6 | ml, hi, kn, ta, de |
| Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first. | M6 | ml, hi, kn, ta, de |
| Could not delete your Google Drive copy. Check your connection and try again. | M6 | ml, hi, kn, ta, de |
| Try again | M6 | ml, hi, kn, ta, de |
| Choose {email} to back up this account's data. | M1 | ml, hi, kn, ta, de |
| Sign-in was cancelled. | M1 | ml, hi, kn, ta, de |
| Allow pop-ups for PaisaFlow, then try again. | M1 | ml, hi, kn, ta, de |
| You're offline. Connect to the internet to sign in. | M1 | ml, hi, kn, ta, de |
| PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access. | M1 | ml, hi, kn, ta, de |
| Couldn't reach Google. Check your connection and try again. | M1 | ml, hi, kn, ta, de |
| Google sign-in didn't load. Check your connection and reload. | M1 | ml, hi, kn, ta, de |
| Couldn't reach Google Drive to check for your data. Check your connection and try again. | M1 | ml, hi, kn, ta, de |
| Date range | M2 | ml, hi, kn, ta, de |
| {count} open | M2 | ml, hi, kn, ta, de |
| {count} open · due {date} | M2 | ml, hi, kn, ta, de |
| {count} open · overdue {date} | M2 | ml, hi, kn, ta, de |
| Month by month, {year} | M2 | ml, hi, kn, ta, de |
| Salary {salary} · fixed {fixed} · flexible {flexible} | M2 | ml, hi, kn, ta, de |
| {cat}: over budget | M2 | ml, hi, kn, ta, de |
| {extra} extra · {spent} / {limit} | M2 | ml, hi, kn, ta, de |
| Top category: {cat} | M2 | ml, hi, kn, ta, de |
| {amount} · {pct}% of spending | M2 | ml, hi, kn, ta, de |
| Fixed costs: {pct}% of salary | M2 | ml, hi, kn, ta, de |
| {cat}: {pct}% used | M2 | ml, hi, kn, ta, de |
| {left} left · {perDay} a day · {days} days to go | M2 | ml, hi, kn, ta, de |
| {left} left | M2 | ml, hi, kn, ta, de |
| {person} owes you {amount} | M2 | ml, hi, kn, ta, de |
| Due · {date} | M2 | ml, hi, kn, ta, de |
| Overdue · {date} | M2 | ml, hi, kn, ta, de |
| Income and spending over time | M2 | ml, hi, kn, ta, de |
| Loading {year}… | M2 | ml, hi, kn, ta, de |
| Couldn't load {year} — showing data on this device | M2 | ml, hi, kn, ta, de |
| {total} · {names} | M2 | ml, hi, kn, ta, de |
| {m1}: {a}% · {m2}: {b}% | M2 | ml, hi, kn, ta, de |
| {amount} · {cat} · {date} | M2 | ml, hi, kn, ta, de |
| From month | M5 | ml, hi, kn, ta, de |
| To month | M5 | ml, hi, kn, ta, de |
| PDF | M5 | ml, hi, kn, ta, de |
| Excel | M5 | ml, hi, kn, ta, de |
| All time | M5 | ml, hi, kn, ta, de |
| of | M5 | ml, hi, kn, ta, de |
| Statement | M5 | ml, hi, kn, ta, de |
| Some older entries are not on this device yet. Connect to the internet to include them. | M5 | ml, hi, kn, ta, de |
| Excel has separate sheets for summary, statement, categories, entries and loans. | M5 | ml, hi, kn, ta, de |

## Texts awaiting sign-off

| Text | Module | Source |
|---|---|---|
| OP-M1-4 texts: POPUP_BLOCKED, OFFLINE, NO_DRIVE_SCOPE, DRIVE_UNREACHABLE, WRONG_ACCOUNT | M1 | M1-LLD (proposed) |
| "Couldn't reach Google. Check your connection and try again." (NETWORK) | M1 | phase-1 `Login.svelte` |
| "Google sign-in didn't load. Check your connection and reload." (GIS_LOAD) | M1 | phase-1 `Login.svelte` |
| "Flexible split adds up to {n}% — make it 100%" | M3 | mockup |
| "Couldn't save. Try again." | M3, M6 | D-30 |
| "Could not delete your Google Drive copy. Check your connection and try again." | M6 | M6-LLD (proposed) |
| OP-M5-6 missing-years note and idle note | M5 | M5-LLD (proposed) |
| "Pick a date", "Enter a name", "Note can be up to 120 characters" | M4 | M4-LLD §3.3 (OP-M4-5) |
| "Pending", "Entry added" | M4 | M4-LLD §5, HLD §5.1 (D-02) |
| "Mark settled" (mockup has "Mark received" / "Mark paid") | M4 | M4-LLD §5, HLD §4.3, FRD |
| "Search" (filter-row search box label; no doc gives one) | M4 | M4-LLD §5 Filter row |
| "Not backed up yet", "Backup file saved.", "Backup file saved. Older years not on this device are missing.", "Backup restored: {n} entries" | M6 | M6-LLD §5.4 (proposed) |
| "Add back anything missing from this backup of {date}? Newer changes are kept.", "{k} damaged records will be skipped." | M6 | M6-LLD §5.4, §6 (proposed) |
| "This file is not a PaisaFlow backup", "This backup belongs to a different Google account" | M6 | M6-LLD §5.4 (proposed) |
| "Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first.", "Type {word} to confirm" (word DELETE) | M6 | M6-LLD §5.5 (proposed) |
| "Try again" (Delete my data local failure) | M6 | D-30 |
| "Delete fixed expense", "Delete “{name}”? …", "Delete category “{name}”?", "Delete type “{name}”?" (dialog titles / bodies with the name filled in) | M6 | M6-LLD §5.1–§5.3, mockup |
| Card / button labels "Backup", "Google Drive", "Last backup", "Back up now", "Download a copy (JSON)", "Restore from file", "Compact sidebar" | M6 | M6-LLD §5.4 element names (no doc gives display text) |
