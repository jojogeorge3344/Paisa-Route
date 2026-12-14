# M2 Dashboard — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M2 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers. Unit tests call `domain/dashboard.ts` with in-memory data (no IndexedDB, no network, no Chart.js). `today` is fixed at `2026-12-13` unless stated. Integration tests use a fake `store/local.ts`, a fake `store/sync.ts` and mock Drive (DP §15.2), with a Chart.js stub that records `new Chart` and `destroy` calls. Manual tests run on a real phone and desktop (DP §15.3).

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M2-001 | DSH-01, FRD §5 | `normFilter({}, today)`; then range from 2026-12-20, to 2026-12-05 | defaults: mode month, ym 2026-12, from 2026-12-01, to 2026-12-13, year 2026, cats [], type all. Range: from 2026-12-05, to 2026-12-20 (swapped) |
| TC-M2-002 | DSH-01 | `periodOf` month 2026-02; month 2028-02; year 2026 | [2026-02-01, 2026-02-28]; [2028-02-01, 2028-02-29]; [2026-01-01, 2026-12-31] |
| TC-M2-003 | FRD §5 Year | (a) live entries in 2024 and 2026, a tombstone in 2022, `knownYears` [2025]; (b) nothing at all | (a) [2026, 2025, 2024]; (b) [2026] |
| TC-M2-004 | FRD §5 Category, DSH-01 acceptance | Entries Food, Petrol, Shopping; `cats` = [] then [c-food, c-petrol] | [] keeps all three; the pair keeps only Food and Petrol, and KPIs / charts are built from them |
| TC-M2-005 | FRD §5 Type | `type` = t-exp; entries t-exp and t-inc | only t-exp entries; `type` = all keeps both |
| TC-M2-006 | DSH-01 | `cats` contains a deleted category id; `type` is a deleted type id | `normFilter` drops the category; type becomes all |
| TC-M2-007 | DSH-01 acceptance, DP §5.2 | Month 2026-12; entries 2026-11-30, 2026-12-01, 2026-12-31, 2027-01-01 and a tombstone dated 2026-12-10 | only 2026-12-01 and 2026-12-31 selected |
| TC-M2-008 | DSH-03 | Income 50,000; expenses 7,000 + 2,000 + fixed rent 15,000 (`fixedId` set) | income 50,000; spent 24,000; saved 26,000; rate 52 |
| TC-M2-009 | DSH-03 | No income, spent 3,000 | saved −3,000; rate 0 (no NaN / Infinity) |
| TC-M2-010 | DSH-03 | Income 1,000 / spent 4,000; income 10 / spent 5,000 | rate −300; rate −999 (floor) |
| TC-M2-011 | DSH-03 | Receivable, saving and payable entries in period | not in Income or Spent |
| TC-M2-012 | WF-04, DP §5.4 | Open loans due 2026-12-13, 2026-12-12, null; a loan with status settled | pending, overdue, pending, settled |
| TC-M2-013 | DSH-05, FRD §5 | Open receivables 5,000 (due 2026-12-15), 3,000 (due 2026-12-10), 2,000 (no due), dated 2025 and 2026; a settled 9,000; period Month 2026-12, `cats` = [c-food] | total 10,000; count 3; order 10 Dec, 15 Dec, no-due; next = {due 2026-12-10, overdue true}; filters ignored |
| TC-M2-014 | DSH-05 | No open payables | To pay total 0, count 0, next null; view "Nothing to pay" |
| TC-M2-015 | DSH-04 | Expenses Rent 15,000, Food 7,000, Petrol 2,000 | rows Rent 63%, Food 29%, Petrol 8%, sorted by amount |
| TC-M2-016 | CAT-05 | Expenses with `catId` of two deleted categories | one row "Uncategorised" (sum of both), colour `--mute` |
| TC-M2-017 | DSH-04, FRD §5 | `trend` Month 2026-12; income 1 Dec 50,000; expense 5 Dec 2,000 | unit day; 31 keys; inc[0] 50,000; sp[4] 2,000; saved[4] −2,000 |
| TC-M2-018 | DSH-04, OP-M2-1 | `trend` Year 2026; Range 2025-01-01 to 2026-12-13 (> 400 days) | Year: unit month, 12 keys 2026-01…2026-12. Long range: unit month, 24 keys. saved = income − spent per key |
| TC-M2-019 | DSH-04, ADR-010 | Month 2026-12; salary 50,000; fixed rent 15,000; Food 18%; Food spent 7,000; Rent spent 15,000 | Food limit 6,300, pct 111, over true; Rent limit 15,000, pct 100, fixed true, over false, near false |
| TC-M2-020 | DSH-04, OP-M2-6 | Food limit 6,300, spent 5,100 (81%) | near true (amber), over false |
| TC-M2-021 | DSH-04 | View by Year or Range | `budgetUsage` returns null; view shows "Switch to Month view to compare spending with budget limits." |
| TC-M2-022 | DSH-01 acceptance | Month view, `cats` = [c-food] | usage has only the Food row; plan salary still from all month entries |
| TC-M2-023 | DSH-04 | Salary 0, Food spent 500 | Food limit 0, pct 0, over true; no division error |
| TC-M2-024 | DSH-06 | Today 2026-12-13; fixed f-1 day 5 posted (`e-fix-f-1-2026-12`), f-2 day 20 not posted, f-3 `active false`, f-4 until 2026-11; filter Month 2026-06 | `fixedComingUp` = [f-2] (uses 2026-12 whatever the filter) |
| TC-M2-025 | DSH-07 | Month view: 3 categories over budget, fixed costs, near-limit Petrol, open receivable, savings history, a one-off | exactly 4 insights: 2 over budget (highest pct first), Top category, Fixed costs |
| TC-M2-026 | DSH-07 | Food 7,000 / 6,300 | title "Food: over budget"; text "₹700 extra · ₹7,000 / ₹6,300" |
| TC-M2-027 | DSH-07, OP-M2-8 | Oct rate 20%, Nov rate 25% | "Savings up" — "November 2026: 25% · October 2026: 20%" |
| TC-M2-028 | DSH-07 | (a) Year view, no open loans, no income; expenses 900 (no `fixedId`) and fixed 15,000. (b) Month 2026-12, no fixed costs, no income history, Petrol 85% used (limit 2,000, spent 1,700), open receivable Arun K ₹5,000 due 2026-12-15 | (a) "Top category" then "Biggest one-off expense" "₹900 · <Category> · <date>"; no budget insights. (b) "Top category: …", "Petrol: 85% used" — "₹300 left · ₹15 a day · 19 days to go", "Arun K owes you ₹5,000" — "Due · 15 Dec", then biggest one-off |
| TC-M2-029 | DSH-07, DSH-08, OP-M2-13 | (a) no entries in period, no history; (b) only tombstoned entries; (c) nothing local, `knownYears` [2024] not loaded; (d) current-year file in Drive, never synced on this device | (a) `insights` = [], view "No insights yet"; (b) `hasData` false; (c) `hasData` true (no empty state, no sample button); (d) view shows no empty state and no sample button |
| TC-M2-030 | DP Q1 | `sampleData("2026-12-13", seedMeta, seeded rnd)` twice | identical output; 12 months 2026-01…2026-12; no date after today; fixed entry ids `e-fix-<fixedId>-<ym>`; salary `catId` c-salary, ₹60,000 in the first 4 months; 4 open receivables (one overdue), 2 open payables |
| TC-M2-031 | NFR-01 | 3,000 entries over 12 months; Year view; one full recompute | < 50 ms in Node (headroom for 300 ms on a phone) |

## 2. Integration tests (fake local store, fake sync, Chart.js stub)

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M2-101 | DSH-09 | Open S4, change Month from Dec to Nov | KPIs and charts show November only; no `getMeta` / `entriesBetween` call after the first load; no page reload |
| TC-M2-102 | DSH-08, FR-10 | New account, no entries; tap "Load sample data" | data written through `putEntry` / `putRecord('fixed', …)`; outbox has `paisaflow-meta.json` and `paisaflow-entries-2026.json`; toast "Sample data loaded"; empty card gone |
| TC-M2-103 | DP §5.4 | Same with today 2026-03-10 | outbox also has `paisaflow-entries-2025.json` |
| TC-M2-104 | DP Q1 | Empty state; another device's entries merge before the tap completes | no sample written; S4 shows the synced data |
| TC-M2-105 | FR-10, DP Q1 | Render S4 with data; scan DOM | no "Load sample data"; no add / edit / delete / mark-settled control; no `local.put*` call outside the sample handler |
| TC-M2-106 | DP §6.4 | Year view, select 2024 (known in Drive, not loaded) | note "Loading 2024…"; `sync.ensureYears([2024])` called once; after the change event the note is gone and 2024 figures shown |
| TC-M2-107 | DP §6.4, OP-M2-9 | Same with fake sync resolving `{ok:false, missing:[2024], reason:'offline'}` | note "Couldn't load 2024 — showing data on this device"; other widgets still render |
| TC-M2-108 | OP-M2-2 | Open loan stored only in `paisaflow-entries-2025.json`; first S4 open | background `ensureYears([2025])`; after load To receive includes the loan |
| TC-M2-109 | ADR-009, LNG-02 | Render S4, switch theme to dark, then language to German, then navigate to S6 | each switch destroys both charts once and recreates them; `Chart.defaults.color` = dark `--mute`; labels "Income", "Spent", "Saved" passed through `t()`; on S6 both charts destroyed, registry empty |
| TC-M2-110 | DSH-06 | Tap "Manage" in Fixed, coming up | `location.hash` = `#settings/fixed` |

## 3. Manual tests

| ID | Req | Steps | Expected result |
|---|---|---|---|
| TC-M2-201 | NFR-01, DSH-09, NFR-02 | Load sample data on a mid-range Android phone at 360 px; switch Month / Range / Year and toggle chips quickly | every update ≤ 300 ms (Performance panel); cards in one column; chips wrap; charts readable |
| TC-M2-202 | Theme, NFR-03, NFR-07 | Dark mode, then reduced motion on | overdue and over-budget red and amber readable (WCAG AA); chart text uses dark tokens; charts appear without animation |
| TC-M2-203 | NFR-03 | Keyboard only and screen reader | reach View by, each filter, every chip (state announced), Manage; canvases announced by `aria-label` |
| TC-M2-204 | LNG-02 | Malayalam, then Tamil | labels, insight texts, month names and chart legends translated |
