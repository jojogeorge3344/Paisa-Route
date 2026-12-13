# ADR-010: One budget plan per month, salary fallback chain, whole-rupee limits including fixed costs

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M3 Budget Planner |
| Sources | FRD §6.1, §6.2; BRD §4.1, BUD-01, BUD-08; DP §5.3; Design/PaisaFlow-mockup.html (`budgetFor`, `calcBudget`) |

## Context

- A plan is stored per user per month (BUD-01). With no server, two devices may create a plan for the same month offline; the plans must not duplicate.
- When no plan is saved, the screen still needs a salary (FRD §6.1 fallback chain).
- Money is whole rupees (FRD §1.2).
- Auto-posted fixed entries count as expenses of their category, but the FRD limit formula only covers flexible money, so a Rent category would always show "over".

## Decision

1. Budget record id is **`b-<YYYY-MM>`**; two devices write the same id and the merge keeps the newer one (ADR-018).
2. Salary for month *m*: saved plan → Σ Salary income entries in *m* → latest earlier saved plan → profile income → 0 (FRD order, which includes BRD's "previous month").
3. `Limit[c] = fixedByCat[c] + round(Flexible × w[c] ÷ 100)` — integer rupees; a category's fixed costs are part of its limit (matches the mockup).
4. Needs and Wants exclude categories that carry fixed costs; those are shown in the Fixed segment.
5. Unsaved plans are never written; only Save plan, Reset to ₹0 and onboarding write a budget record.

## Consequences

- No duplicate plans; last save wins across devices.
- Fixed categories are not falsely flagged over budget.
- Σ of rounded limits may differ from Flexible by a few rupees.
- Point 3 adds to the FRD formula and needs business sign-off (OP-M3-1).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Random budget ids | Duplicates when two devices create a plan for the same month. |
| Exact FRD formula (flexible only) | Fixed categories always over budget. |
| Store paise / decimals | FRD stores whole rupees. |
