# M3 Budget Planner — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M3 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/domain/budget.ts` | `salaryFor`, `fixedFor`, `weightsFor`, `calcBudget`, `budgetFor`, `spentByCat`, `fixedStatus`, `createInitialBudget`, `budgetId`; helpers `toSalary`, `clampPct`, `pctOfSalary`, `daysInMonth`, `perDay`; types `Plan`, `BudgetInput` |
| `src/views/Budget.svelte` | Svelte 5 component (ADR-024, D-06), props `{ route, meta }`; replaces `renderBudget(root, state)` |

## 2. Data shapes

```js
// meta.budgets[] (DP §5.3)
{ id: "b-2026-12", ym: "2026-12", salary: 50000,
  w: { "c-food": 18, "c-sip": 27 },        // category id -> percent (0..100), integers
  updatedAt: 1797177600000, deviceId: "d-7Qx", deleted: false }

// Plan returned by budgetFor / calcBudget
{ salary, fixed: Fixed[], fixedTotal, fixedByCat: {catId: int},
  w: {catId: int}, wsum, flexible, limits: {catId: int},
  needs, wants, saveTotal, spendLimit, saved: boolean }
```

## 3. Functions

### 3.1 `budgetId(ym) → string`
Returns `"b-" + ym`. Guarantees one plan per month across devices (ADR-010).

### 3.2 `salaryFor(meta, entries, ym) → int` (FRD §6.1)
```text
plan = live budget with id b-ym
if plan: return plan.salary
s = Σ amount of entries where kind = income and catId = 'c-salary' and date in ym
if s > 0: return s
prev = live budgets with ym' < ym, sorted by ym' descending, first
if prev: return prev.salary
return meta.profile.monthlyIncome || 0
```

### 3.3 `fixedFor(meta, ym) → Fixed[]`
Live fixed where `active` and `from ≤ ym` and (`until` is null or `until ≥ ym`). String comparison of `YYYY-MM` is valid.

### 3.4 `weightsFor(meta, ym) → {catId: int}`
For each live category with `kind ∈ {expense, saving}`: `v = plan?.w[c.id] ?? c.pct`; include only if `v > 0`.

### 3.5 `calcBudget(salary, fixed, w, categories) → Plan`
`categories` (live categories) gives each limit's `grp`/`kind`; an unknown id counts toward no group (D-15).
```text
fixedTotal  = Σ f.amount
fixedByCat  = group fixed by catId, Σ amount
flexible    = max(0, salary − fixedTotal)
wsum        = Σ w
limits[c]   = (fixedByCat[c] || 0) + round(flexible × w[c] ÷ 100)     // ADR-010
also limits[c] = fixedByCat[c] for fixed categories with no weight
needs       = Σ limits[c] where cat.grp = need and c not in fixedByCat
wants       = Σ limits[c] where cat.grp = want and c not in fixedByCat
saveTotal   = Σ limits[c] where cat.kind = saving
spendLimit  = Σ limits[c] where cat.kind = expense
```
`pctOfSalary(v, salary) = salary > 0 ? v ÷ salary × 100 : 0`. Per day = `perDay(limit, ym) = floor(limit ÷ daysInMonth(ym))` (TC-M3-002) where `daysInMonth = new Date(y, m, 0).getDate()`.

### 3.6 `budgetFor(meta, entries, ym) → Plan`
`calcBudget(salaryFor(...), fixedFor(...), weightsFor(...), live categories)` with `saved = plan exists`.

### 3.7 `spentByCat(entries, ym) → {catId: int}`
Σ amount of entries with `kind = expense` in `ym`, including auto-posted fixed entries. Over when `spent > limit` → text `"₹X over · spent ₹Y"` with `X = spent − limit`.

### 3.8 `fixedStatus(fixed, entries, ym, today) → 'paid' | 'upcoming'`
`paid` if a live entry with `fixedId = f.id` exists in `ym`; otherwise `upcoming`.

### 3.9 `createInitialBudget(ym, income, categories) → Budget`
Returns `{ id: budgetId(ym), ym, salary: income, w: {c.id: c.pct for expense/saving with pct > 0} }`; caller saves through M7 `local.putRecord('budgets', rec)`.

## 4. View behaviour (`views/Budget.svelte`)

| Element | Rule | Message |
|---|---|---|
| Month picker | Default current month; change discards unsaved edits and recomputes. Non-empty text that is not YYYY-MM (01-12) is put back (Firefox, desktop Safari) | — |
| Salary input | Integer ≥ 0; recompute 450 ms after last keystroke; restore `selectionStart` after re-render | — |
| Category % input | Integer 0–100, clamp out-of-range; recompute live | — |
| Split check | `wsum = 100` → "Flexible split adds up to 100%"; else warning with actual total | — |
| Save plan | `local.putRecord('budgets', {id, ym, salary, w})` | "Budget plan saved for <Month YYYY>" |
| Reset to ₹0 | `local.putRecord('budgets', {id, ym, salary: 0, w: defaults})` | "Budget reset to ₹0 — enter your salary" |
| Manage fixed expenses | `location.hash = '#settings/fixed'` | — |
| Saving card | For `kind = saving` show "Move this on salary day — pay yourself first." | — |
| Ready card | Shown when routed with `ready=1` and not dismissed in this session | — |

## 5. Error handling

- Salary not a number or negative → treated as 0 for maths; field keeps the user's text until blur, then normalises.
- Missing category for a weight key (category deleted) → skip that weight; it is not rendered.
- `putRecord` failure (IndexedDB) → M7 rejects to the view (M7-LLD §6.8); `Budget.svelte` catches it, keeps the unsaved edits in view state and toasts "Couldn't save. Try again." (D-30, proposed text).

## 6. Worked example (FRD §6.1)

Salary ₹50,000; fixed rent ₹15,000 (category Rent); flexible ₹35,000. Food 18% → ₹6,300; per day in a 31-day month ₹203. Savings 40% → ₹14,000. Rent limit = ₹15,000 + 0 = ₹15,000, so the auto-posted ₹15,000 rent entry is exactly on budget, not over.
