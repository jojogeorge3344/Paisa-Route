# Development Plan — index

Module-wise implementation plans executed by the `paisaflow-lead` orchestrator (`.claude/agents/paisaflow-lead.md`, procedure in `.claude/skills/paisaflow-module-pipeline/SKILL.md`). Each plan argues from its module LLD; the spec-writer turns its tasks into the module's OpenSpec `tasks.md`, and the developer works through them test first.

Status of every plan: **Ready for development.** All open questions are resolved in [Decisions.md](Decisions.md) (D-01 … D-48).

## Build order and plans

Order follows the cross-module contracts in `Docs/LLD/PaisaFlow-Overall-LLD.md` §7.

| # | Module | Plan | Tasks | QA cases mapped | Decisions | Adds dependency |
|---|---|---|---|---|---|---|
| 1 | M7 Platform, Storage & Sync | [M7-Platform-Storage-Sync-Plan.md](M7-Platform-Storage-Sync-Plan.md) | 14 | 23 / 23 | D-07–D-14 | `fake-indexeddb` (ADR-022), `jsdom` (dev, D-03) |
| 2 | M3 Budget Planner | [M3-Budget-Planner-Plan.md](M3-Budget-Planner-Plan.md) | 10 | 21 / 21 | D-15–D-18 | — |
| 3 | M4 Financial Tracker | [M4-Financial-Tracker-Plan.md](M4-Financial-Tracker-Plan.md) | 12 | 27 / 27 | D-19–D-28 | — |
| 4 | M6 Settings | [M6-Settings-Plan.md](M6-Settings-Plan.md) | 15 | 26 / 26 | D-29–D-30 | — |
| 5 | M1 Auth & Onboarding | [M1-Auth-Onboarding-Plan.md](M1-Auth-Onboarding-Plan.md) | 12 | 26 / 26 | D-31–D-36 | — |
| 6 | M2 Dashboard | [M2-Dashboard-Plan.md](M2-Dashboard-Plan.md) | 12 | 21 / 21 | D-37–D-42 | `chart.js` (ADR-009) |
| 7 | M5 Reports | [M5-Reports-Plan.md](M5-Reports-Plan.md) | 10 | 22 / 22 | D-43–D-48 | `jspdf`, `jspdf-autotable` (ADR-013), `exceljs` (ADR-014) |

"Mapped" includes cases marked manual (visual, real device, real Office apps); each plan's final task lists them with the reason.

## Cross-module handoffs

Where one module creates something a later module finishes. Each plan states its side; listed here so nothing is built twice.

| Item | Created by | Finished / replaced by |
|---|---|---|
| `src/domain/onboarding.ts` (`onboardingStep` only) | M7 Task 8 | M1 Task 2 adds `newMeta`, `currentYm` |
| `ensureToken`, `invalidateToken` (minimal, in `src/auth/google.ts`) | M7 Task 8 | M1 Task 4 full M1-LLD §3.1 version |
| `revoke()` in `src/auth/google.ts` | M6 Task 7 | M1 Task 5 verifies |
| Seed ids vs `SEED_IDS` (TC-M7-042) | M7 Task 1 (ids from M6-LLD §2.2) | M6 Task 1 test against `SEED_IDS` |
| "Uncategorised" label | M4 inline `t('Uncategorised')` | M6 `catLabel` replaces it; M2 and M5 use `catLabel` |
| `loanState(entry, today)` | M4 `domain/entries.ts` | M2 re-exports, M5 consumes |
| `jsdom` dev dependency | M7 | M2 reuses (adds only if missing); M5 uses none |
| Chart.js `chart(id, cfg)` helper | M2 (Dashboard) | M5 reuses if exported (M5 OQ-5) |
| `fake-indexeddb` | M7 Task 2 | M4, M6 reuse |

## Contract mismatches found while planning

Module LLD wins over Overall LLD (AGENT.md). Update Overall LLD §7 when the module ships.

- `ensureToken` resolves `null` on failure (M1-LLD, M7-LLD §6.6), not "rejects" as §7 says. All plans type it `Promise<string | null>`.
- `invalidateToken()`, `onAuthState(fn)`, `renewInteractive()` are used but missing from §7.
- `removeAll({interactive})` (M7-LLD §6.9) vs `removeAll()` (§7): argument optional.
- `loanState` also returns `null` for non-loan entries (M4-LLD §3.7).
- `catLabel`, `getDevice()`, `names()`, `local.on('change')`, `outboxFiles`, `applyMerged`, shared record types: used across modules, defined only in module LLDs.
- Signature extensions plans make (each updates its own LLD in the same task): `calcBudget(…, categories)` (M3), `validateFixed(form, categories)` (M6), `dueFixed`/`upcomingFixed` extra params and `filterEntries(…, categories)` (M4), `normFilter(…, meta)` (M2), `t(text, vars, lang?)` (M5 OQ-1, touches M7).

## Decisions

All 40 planning questions are answered in [Decisions.md](Decisions.md), which also holds the **Translation backlog** and **Texts awaiting sign-off**. Neither blocks a merge (D-01, D-02).

## Note on size

Plans are longer than their LLDs (roughly 1.5–3×) because they carry exact test assertions and values from the Test-Specs. They reference LLD sections rather than copying pseudocode.
