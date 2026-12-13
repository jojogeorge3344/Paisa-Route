# M3 Budget Planner — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M3 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> V["views/Budget.svelte<br/>S5 Budget Planner"]
  V --> B["domain/budget.ts<br/>budgetFor, calcBudget"]
  B --> L["store/local.ts"]
  V --> L
  L --> IDB[("IndexedDB meta + entries")]
  L --> OB[("outbox")]
  OB -.-> SY["store/sync.ts (M7)"] -.-> DRV[("Drive paisaflow-meta.json")]
  M1["M1 onboarding"] --> B
  M2["M2 dashboard widget"] --> B
  M6["M6 Fixed / Categories"] --> L
  M4["M4 Tracker entries"] --> L
```

## 2. Components

| Component | Responsibility |
|---|---|
| `views/Budget.svelte` | Render S5; hold unsaved edits (salary, `w`) in view state; debounce salary input 450 ms; keep cursor position; call Save / Reset; show toasts and badge. |
| `domain/budget.ts` | Pure functions: `salaryFor`, `fixedFor`, `weightsFor`, `calcBudget`, `budgetFor`, `spentByCat`, `fixedStatus`. No DOM, no storage writes. |
| `store/local.ts` (M7) | `getMeta()`, `entriesBetween(ym + '-01', ym + '-31')` (live entries of the month), `putRecord('budgets', record)` which stamps `updatedAt`/`deviceId` and queues `paisaflow-meta.json` in the outbox. |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Budget plan | `meta.budgets[]` record `{ id: "b-YYYY-MM", ym, salary, w, updatedAt, deviceId, deleted }` | R/W |
| Fixed expenses | `meta.fixed[]` | R |
| Categories (kind, grp, pct, color) | `meta.categories[]` | R |
| Profile income | `meta.profile.monthlyIncome` | R |
| Entries of month (Salary income, expenses, fixed entries) | `entries` store, index `date` | R |

## 4. Main flows

### 4.1 Open S5 for month m

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Budget.svelte
  participant B as domain/budget.ts
  participant L as store/local.ts
  U->>V: open #budget (or change month)
  V->>L: getMeta(), entriesBetween(m-01, m-31)
  L-->>V: meta, entries
  V->>B: budgetFor(meta, entries, m)
  B-->>V: plan {salary, fixed, flexible, limits, needs, wants, saveTotal, spendLimit, wsum, saved}
  V->>B: spentByCat(entries), fixedStatus(fixed, entries, today)
  V-->>U: render hero, bar, fixed list, cards
```

### 4.2 Edit and save

```mermaid
sequenceDiagram
  actor U as User
  participant V as views/Budget.svelte
  participant B as domain/budget.ts
  participant L as store/local.ts
  U->>V: type salary
  Note over V: debounce 450 ms, keep cursor
  V->>B: calcBudget(salary, fixed, w)
  B-->>V: new plan → re-render numbers only
  U->>V: change Food % to 20
  V->>B: calcBudget(...) live
  U->>V: Save plan
  V->>L: putRecord(budgets, {id:"b-2026-12", ym, salary, w})
  L-->>V: ok (outbox += meta)
  V-->>U: badge "Saved plan" · toast "Budget plan saved for December 2026"
```

### 4.3 First login (from M1)

At the end of S3, M1 calls `createInitialBudget(ym, income, categories)` which saves `b-<current month>` with `salary = income` and `w` = category defaults, then navigates to `#budget?ready=1`. S5 shows the "Your budget plan is ready" card (BUD-10, ONB-06): **Add rent / EMI** → `#settings/fixed`; **Got it** → dismiss for this session.

## 5. States

| State | Trigger | UI |
|---|---|---|
| Unsaved | Plan computed from fallback chain | No badge |
| Edited | User changed salary or % | Values recalc live; month change discards edits |
| Saved | Save plan, Reset, or onboarding | "Saved plan" badge |
| Split ≠ 100 | Σ w ≠ 100 | Warning with the actual total |
| Salary 0 | Reset or no data | All values 0, no division errors |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 ≤ 300 ms | Pure O(categories + entries of month) maths; only numbers re-rendered on input |
| NFR-02 responsive | Cards stack in one column < 900 px; salary input font ≥ 16 px |
| NFR-03 accessibility | Each % input labelled with category name; split warning in `aria-live` |
| LNG-02 | All labels via `t()`; month name via `Intl.DateTimeFormat(lang, {month:'long', year:'numeric'})` |
