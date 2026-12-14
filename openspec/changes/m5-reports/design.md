# Design: M5 Reports

## Context

See proposal.md (Why). Detailed design is [Docs/LLD/M5-LLD.md](../../../Docs/LLD/M5-LLD.md); this file records only files, reuse, contracts and decisions. Full analysis: [.paisaflow/m5/01-requirements.md](../../../.paisaflow/m5/01-requirements.md), [.paisaflow/m5/02-architecture.md](../../../.paisaflow/m5/02-architecture.md). `#reports` is already in `main.ts` ROUTES and the Shell nav, and falls through to `Placeholder` in `src/App.svelte`.

## Goals / Non-Goals

**Goals:** screen S7 per M5-LLD §6; preview, PDF and Excel read one pure report model; libraries stay in lazy chunks; the existing e2e suite stays green.

**Non-Goals:** see proposal.md (Out of scope). No change to the CSP, `public/sw.js` (the build already precaches lazy chunks), `ui/chart.ts` or any backend.

## Files touched (ADR-024 layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `src/domain/reports.ts`, `reports.test.ts` | Create (pure L2) | M5 |
| `src/export/pdf.ts`, `pdf.test.ts` | Create | M5 |
| `src/export/excel.ts`, `excel.test.ts` | Create | M5 |
| `src/views/Reports.svelte`, `Reports.test.ts` | Create (`<script module>` helpers and S7 component) | M5 |
| `tests/e2e/M5-reports.spec.ts` | Create | M5 |
| `src/App.svelte` | Add the `#reports` branch mounting `Reports` | M7 file, M5 branch (D-04) |
| `src/i18n/dict.ts` | Add missing keys only, never duplicate a row | M7 file |
| `package.json`, `package-lock.json` | Add the three pinned packages | shared |
| `Docs/LLD/M5-LLD.md` | §1, §2, §3.4, §6 updates | M5 |
| `Docs/LLD/PaisaFlow-Overall-LLD.md` §7, `Docs/Development-Plan/Decisions.md`, M5 QA rows | Signature rows, translation backlog, changed Expected Results | shared (D-05) |

Not created: `BE/`, `FE/`, `UnitTests/`, `Playwright/`, `tests/e2e/fake-google.ts`; no pytest (ADR-023).

## Reused code

- `domain/budget.ts`: `budgetFor`, `daysInMonth`, `isLive`, `isYm`.
- `domain/entries.ts`: `loanState`, `openLoans`, `normaliseStatus`, `ymOf`. `domain/fixed.ts`: `localToday`, `pad`. `domain/settings.ts`: `catLabel` (screen and Excel only).
- `store/local.ts`: `getMeta`, `entriesBetween`, `knownYears`, `dataVersion`, `getDevice`. `store/sync.ts`: `ensureYears`.
- `ui/chart.ts`: `chart`, `cssv`. `i18n/translate.ts`: `t`, `money`, `ymLabel`, `dLabel`, `names`, `LANGS`.
- `ui/EmptyState.svelte`, `ui/Pill.svelte`, `ic('down')`, the `.paper` classes in `theme.css`, mockup markup.
- `views/Dashboard.svelte` pattern: per-account state in `<script module>`, `onRender`, chart registry and destroy, failed-year memory.
- `tests/e2e/seed.ts`: `seed`, `fakeGoogle`, `fakeDrive`, `M6_META` (has a saved `b-2026-12` plan).
- `dashboard.ts` `byCategory` / `periodOf` / `trend` do not fit these shapes and are not used.

## Contracts

- **Provided to other modules:** none.
- **Consumed:** as listed under Reused code; all on `main`.
- **M5 internal signatures:** plan Tasks 1–8. `highlights(model, fmtMoney, fmt = { t, ym, dow })` (D-44); `ym` gives the short form "Dec 2026" (D-45).
- `export/*` takes `(model, ctx)` and returns a `Blob`; it never reads the store, saves or shows messages (ADR-013). `ctx.cur` is `prefs.currency`, not the `prefs.cur` written in ADR-014.
- The view calls only `domain/*`, `export/*`, `store/local.ts` and `sync.ensureYears`; never `drive.ts` or `fetch`.

## Decisions

Where these override the plan or LLD text, follow these.

- **ADRs:** 001 (no user selector), 005 (TWA uses the `<a download>` path), 009 (charts destroyed and recreated), 010 and 011 (budget only from `budgetFor`; older years only through `ensureYears`), 013, 014, 015 (missing category is "Uncategorised"), 019 (user text is never translated and carries `data-nt`), 020 (no CDN, no `{@html}` with user data, no `unsafe-eval`), 022, 024.
- **E2E file** is `tests/e2e/M5-reports.spec.ts` (lower-case screen name like the other specs), not the plan's `M5-Reports`.
- **E2E fakes** come from `tests/e2e/seed.ts` (D-28); no `fake-google.ts`. For TC-M5-N11, register a `page.route` for the 2025 file id (from `drive.files`) after `seed`; leave the shared harness alone.
- **Svelte component** replaces `renderReports(root, state)` (D-06).
- **Cache key** also holds the account `sub`: `data` carries `getDevice().sub` next to `version`. Sign-out does not reload the page or bump `dataVersion`, so the LLD key could return another account's model.
- **Model strings are English only** (`title`, `sub`, `loanStatus`): they serve `fileName` and the English PDF. Screen, Excel and German PDF format from structured fields (`params`, `period`, `catId`, loan state) with dictionary keys; never parse the English strings. `dLabel` has no year and `ymLabel` uses the long month, so M5 formats "d MMM yyyy" and "Dec 2026" itself; the PDF uses English or `Intl` `de-DE`, not the screen-language helpers (D-44).
- **Category and type names** travel on the model, because `export/*` and `highlights` may not read the store: `buildReport` copies `meta.categories` and `meta.types` onto `Model.categories` and `Model.types`. A name comes only from a live (`isLive`) record, else it is "Uncategorised". Screen and Excel use `catLabel(catId, model.categories)` (types: the same live-record rule on `model.types`); `highlights` uses its injected `fmt.t('Uncategorised')`, and for the PDF `fmt.t` is bound to the PDF language (D-44, D-48), because `catLabel` answers in the screen language. Group is the live category's `grp` (TC-M5-030, TC-M5-109c).
- **Excel `t()`** applies to app strings only. Notes, person and category names are written raw as plain string values, never as `{ formula }`.
- **Excel loans** (LLD §5.1): "Status" holds the translated Pending / Overdue / Settled and "Settled on" is a separate date cell.
- **Open loans** are `status !== 'settled'` (stray `pending` / null statuses count as open, OP-M4-1).
- **Budget** (`budgetFor` never returns null): show the chart and Budget / Used only when `budget?.saved`; pass it the month's unfiltered entries, not the category-filtered list.
- **Charts:** `ui/chart.ts` puts money ticks on `scales.y` unless a `callback` is set, so horizontal bars (pRank, pBud, pLoan) give `y` its own callback and format `x`; pTrend also formats `y1`. `chart()` runs `t()` on dataset labels, so after it resolves restore pStack's raw category names and call `update('none')`. The paper is always white: use the mockup's fixed light colours. The view keeps its own registry (D-42).
- **Export timing:** `chart()` is async, so await the pending chart promises before `makePdf`. `chartImage` returns null for a missing or destroyed canvas (`!chart?.canvas`) and does not throw.
- **Load flow:** render local data first and re-render when the older year arrives (NFR-01); discard a result whose parameters are no longer current; do not re-ask a failed year on every render.
- **Dictionary:** reuse the rows in `dict.ts`; copy the mockup `R` row, with its six languages, for a string only the mockup has. Keys in neither (for example "From month", "To month", "PDF", "Excel", "All time", "of", "Statement", "Uncategorised", the OP-M5-6 texts, a template with no rows to build it from) are English keys plus the Translation backlog (D-01, D-02); for those keys only, this overrides the plan's "6 languages" constraint. The idle note is the LLD §6 text, not the mockup one.
- **Composite texts** are assembled from existing rows, never added as one new template key (that would print wholly in English): footer `t('PaisaFlow report')` and `t('Page')` + " i " + `t('of')` + " n"; header `t('generated')`; loan status from `t('Pending')` / `t('Overdue')` + `t('due')` and `t('Settled on')`; dates via `Intl` `de-DE`. All use `pdfLang`. A new key only where no row exists.
- **German PDF, untranslated strings:** "of", "All time" and other keys without a German row print in English until translated (D-01), so the footer reads "Seite 1 of 3". No German text is invented. Task 6.1 updates the TC-M5-024 Expected Result to say so.
- **Month and date fields:** an empty or invalid value never reaches the model; the last valid value is kept (the field's default before any change). Valid means `isYm` (`domain/budget.ts`) for month fields, `isRealDate` (`domain/entries.ts`) for date fields, and a year of 2000–2100 as for Year (a half-typed year passes `isRealDate`). Do not write the old value back into the input, which would break typing. Year keeps its own rule.
- **Report content:** a week or range crossing two months is `multiMonth`, so Statement, pRank and pStack appear (LLD wins over FRD §8.1). The preview tables follow the mockup `reportPaper`, including Transactions when the box is ticked. A category filter leaves the other budget bars in place (mockup). The PDF KPI label is "SAVINGS"; "(%)" in LLD §4.1 is the value format.

## Risks / Trade-offs

- [`showSaveFilePicker` needs a recent tap; a slow first export can give "Could not save the file here (18)."] → keep the LLD behaviour; a second tap works once the chunk is cached; check in TC-M5-201.
- [About 1.4 MB of lazy chunks is precached by the service worker at install] → accepted.
- [CSP probe was a static grep only] → e2e fails on CSP console messages; smoke both downloads once on `vite build` + `vite preview`; stop if a library needs `unsafe-eval`.
- [`jspdf@2.5.1` may have `npm audit` advisories (not run)] → pinned by ADR-013/020; run the audit after install and report; no `html()` calls.
- [Dark theme gives chart images light labels on a white PDF] → visual check, close to OP-M5-5.
- [Android TWA download unconfirmed] → manual gate TC-M5-205 (OP-M5-1).
- [TC-M5-P02 expects "1 Feb – 29 Feb 2028" but the Monthly header reads "Feb 2028"] → LLD wins; P02 is checked on the period.

## Open Questions

Business sign-off pending, none blocking: "?" for Indic text in PDFs (OP-M5-4); the older-years note and idle note texts (OP-M5-6).
