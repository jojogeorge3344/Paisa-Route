# Design: M2 Dashboard

## Context

See proposal.md (Why). Detailed design is [Docs/LLD/M2-LLD.md](../../../Docs/LLD/M2-LLD.md); this file records only files, reuse, contracts and decisions. Full analysis: [.paisaflow/m2/01-requirements.md](../../../.paisaflow/m2/01-requirements.md), [.paisaflow/m2/02-architecture.md](../../../.paisaflow/m2/02-architecture.md). M7, M3, M4, M6 and M1 are merged; `#dashboard` currently falls through to `Placeholder` in `src/App.svelte`.

## Goals / Non-Goals

**Goals:** screen S4 per M2-LLD §4; all figures from pure `domain/dashboard.ts`; a shared chart builder M5 can reuse; the existing e2e suite stays green.

**Non-Goals:** see proposal.md (Out of scope). No change to `vite.config.ts`, the CSP or any backend.

## Files touched (ADR-024 layout, AGENT.md ownership)

| File | Action | Owner |
|---|---|---|
| `src/domain/dashboard.ts`, `dashboard.test.ts` | Create (pure L2) | M2 |
| `src/views/Dashboard.svelte`, `Dashboard.test.ts` | Create (S4; jsdom test) | M2 |
| `src/ui/chart.ts`, `chart.test.ts` | Create: `chart(canvas, cfg): Promise<Chart \| null>` | M2 file in M7's `ui/` (D-42, D-04) |
| `tests/e2e/M2-dashboard.spec.ts` | Create | M2 |
| `src/config.ts` | Add `ALERT_PCT = 80`, `TREND_MAX_DAYS = 400` | shared |
| `src/App.svelte` | Add the `#dashboard` branch mounting `Dashboard` | M7 file, M2 branch (D-04) |
| `src/i18n/dict.ts` | Add missing keys only, never duplicate a row | M7 file |
| `package.json`, `package-lock.json` | Add `chart.js` only | shared |
| `Docs/LLD/M2-LLD.md` | §1, §3 (incl. §3.13, §3.16), §4.1, §4.3, §4.4, §5 updates | M2 |
| `Docs/LLD/PaisaFlow-Overall-LLD.md` | §2 source tree: add `ui/chart.ts` (M2, shared Chart.js builder); §7: chart builder row (`Promise<Chart \| null>`, used by M5); `loanTotals` not used by M2; `buildSampleData` not used by M2; `main.onRender` | shared (D-05) |
| `Docs/Development-Plan/Decisions.md` | Translation backlog | shared |

Not created: `BE/`, `FE/`, `UnitTests/`, `Playwright/`; no pytest (ADR-023).

## Reused code

- `domain/budget.ts`: `isLive` (re-export), `budgetFor`, `fixedFor`, `daysInMonth`.
- `domain/entries.ts`: `loanState` (re-export, D-37), `normaliseStatus`, `newEntryId`, `ymOf`. Not `loanTotals` (its next due date mixes both kinds) or `loanLists` (keeps settled loans after the open ones, no date tiebreak): `loans()` keeps open loans only and orders them by due date (none last), then date (M2-LLD §3.9).
- `domain/fixed.ts`: `localToday`, `pad`, `upcomingFixed`, `fixedEntryId`, `postDate`.
- `domain/settings.ts`: `catLabel`, `SEED_CATEGORIES`, `seedMeta`. Not `buildSampleData` (2 months, one loan, no payables).
- `store/local.ts`: `getMeta`, `entriesBetween`, `knownYears`, `getEntry`, `getDevice`, `putRecord`, `putEntry`, `on`. `store/sync.ts`: `ensureYears`.
- `i18n/translate.ts`: `t`, `money`, `ymLabel`, `dLabel`. `ui/EmptyState.svelte`, `ui/Pill.svelte`, `ui/ui.ts` `toast`. `main.ts`: `onRender`, `go`. `theme.css` classes and mockup markup.
- `tests/e2e/seed.ts`: `seed`, `captureToasts`, `toasts`, `store`.

## Contracts

- **Provided:** `chart(canvas, cfg): Promise<Chart | null>` in `src/ui/chart.ts` (M2, used by M5); overrides the plan's Task 9 `Promise<Chart>`. After the lazy import the builder returns `null` and creates nothing for a detached canvas (`!canvas.isConnected`); otherwise it calls `Chart.getChart(canvas)?.destroy()` before `new Chart`, so overlapping redraws cannot throw "Canvas is already in use". Each view keeps its own chart registry and `destroyCharts()`, and destroys the chart of a draw that resolves after its teardown.
- **Consumed:** as listed under Reused code; all on `main`. Only the `chart.js` package is new.
- **Domain signatures** (plan Tasks 1–7, D-41): `normFilter(f, today, meta)`; `insights(ctx, today)` returns `{ key, vars }` messages with injected formatters; `budgetUsage(...).sub` is numeric; `fixedComingUp(meta, entries, today, existing = () => undefined)`, which returns `upcomingFixed`'s `{ fixed, date }` rows (overrides the plan's `Fixed[]`).

## Decisions

Where these override the plan text, follow these.

- **ADRs:** 009 (computed on device, charts recreated), 010 (limits only from `budgetFor`), 011 (older years only through `ensureYears`), 012 (`e-fix-*` ids; a tombstone means do not re-add), 018 (writes through `store/local.ts`, tombstones excluded), 019, 020 (`{value}` only, no user data in `{@html}`, no CDN), 022, 024.
- **Svelte component** replaces `renderDashboard` (D-06). It takes `meta` as a prop and follows `onRender`, like `Budget.svelte` (the plan says "no props").
- **Fixed coming up** builds on `upcomingFixed` with `getEntry` as `existing` (D-21 "M2 uses the same signature", ADR-012). M2-LLD §3.13 as written would list a cost the user deleted for this month, so update §3.13. `upcomingFixed` builds its "posted" set from every entry passed in, with no date filter, so `fixedComingUp` passes only entries with `ymOf(date) = ymOf(today)`. It sorts by date only, so re-sort by day, then name. The view shows `dLabel(date)`, where `date` is the clamped `postDate(fixed, ym)`, never raw `fixed.day`. TC-M2-024 is unaffected. Keeping the LLD text was rejected: it promises an auto-add that never happens.
- **Loan list headings** are "To receive" / "To pay", the label column of M2-LLD §4.2 (module LLD wins). FRD §5 names the widget "Who owes you / Whom you owe"; confirmed at spec review round 1.
- **Loan status:** map loaded entries through `normaliseStatus` before the domain calls, so S4 and S6 agree.
- **Sample writes** stay per record (`putRecord('fixed', …)`, `putEntry`), as M2-LLD §4.3 and TC-M2-102 say; the view skips recompute while the load runs. One atomic `putMany` was rejected because it needs LLD and Test-Spec changes.
- **Sample failure** toast "Couldn't save. Try again." (D-30); records already written stay; make M2-LLD §5 agree with §4.3.
- **State kept in `<script module>`,** keyed by signed-in account: filter state, ensured years, `loadedYears` (D-40; the current year counts only once its Drive file, if any, has synced here). `App.svelte` remounts the view on theme or language change, and sign-out does not reload the page.
- **Period label** on the Income and Spent tiles (M2-LLD §4.2), as in the mockup: Month `ymLabel(ym)`, Year the year, Range `dLabel(from) – dLabel(to)`.
- **Sample data** is not a literal port of the mockup `seed()`; the rules are in the spec "Sample data content" and task 7.1.
- **Year note:** the background loan load shows the loading and failure notes too, one per year (M2-LLD §4.1(5)). A failed year, background ones included, is dropped from the once-per-session set and requested again on a later filter change. Clear the note and re-read when `ensureYears` resolves, not only on a `change` event (deferred while an input has focus, absent if nothing merged). Add only years not in `missing` to `loadedYears`.
- **Charts:** `chart.js` imported lazily inside the builder, so a view-side check before the call cannot stop a stale draw: the detached-canvas and `getChart` guards are in the builder (see Contracts), and the view only destroys a chart that resolves after teardown and ignores `null`. A rejected import leaves tiles and lists working. Translate dataset labels only, not doughnut category names. Unmount teardown covers theme and language; the chart effect also follows the render tick (TC-M2-109 mounts the view alone).
- **Dates:** `''` counts as missing in `normFilter`; step day keys with local fields, never `toISOString` (D-20).
- **Names** (category, type, person, fixed cost) carry `data-nt` so `translateDOM` does not rewrite them.
- **Heading** stays `<h1 tabindex="-1">{t('Dashboard')}</h1>`; existing e2e specs assert it.
- **Already present:** `jsdom` and the Vitest `browser` condition.
- **New strings** are English keys plus the Translation backlog (D-01), not rows in six languages.
- **E2E** uses `tests/e2e/seed.ts`, not copies of the `login.spec.ts` fakes. The sample data port carries no demo e-mail users (OP-M1-1).
- **`{@html` grep** (plan Task 12): static `ic(...)` icons are allowed.

## Risks / Trade-offs

- [An account with fixed costs but no entries can load sample data and gain extra rent/EMI rows] → follows M2-LLD §3.15 / DSH-08; differs from S11 (OP-M6-7). For the business owner.
- [A load that fails after the fixed costs but before any entry leaves the empty card; a retry adds a second rent/EMI pair] → accepted, same cause as the row above.
- [About 200 per-record writes fire 200 change events] → recompute suppressed during the load.
- [A partly typed year such as `0202` builds thousands of month points] → no document gives a bound; left as is.
- [A partial sample load removes the card, so there is no retry] → accepted (M2-LLD §4.3).
- [Insight keys have no ml/ta text, so TC-M2-204 passes only partly] → D-01, not a merge blocker.

## Open Questions

Business confirmation pending; the texts are used as written and do not block: insight texts (OP-M2-5), year load notes (OP-M2-9), sample toast (OP-M2-10), mockup extras not built (OP-M2-4).
