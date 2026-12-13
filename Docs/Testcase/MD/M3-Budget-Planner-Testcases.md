# M3 Budget Planner — Test Cases

Version 1.0 · 14 December 2026 · Baseline: Google Drive design (ADR-001). Spec Ref points to [Test-Spec](../../Test-Spec/M3-Test-Spec.md), FRD and BRD IDs.

Positive: 14 · Negative: 7 · Total: 21

| TC ID | Feature / Screen | Scenario | Type | Preconditions | Steps | Test Data | Expected Result | Priority | Spec Ref | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-M3-P01 | Calculation | Worked example limits | Positive | Dec 2026: salary 50,000, fixed 15,000; Food 18%, Savings 40% | 1. Open Budget Planner for Dec 2026 | - | Flexible ₹35,000; Food ₹6,300 (₹203/day); Savings ₹14,000 | High | BUD-03, TC-M3-001, TC-M3-002 |  |  |
| TC-M3-P02 | Calculation | Salary from saved plan first | Positive | Saved plan salary 40,000; Salary entries 55,000 in same month | 1. Open the month | - | Salary shows ₹40,000 | Medium | TC-M3-007 |  |  |
| TC-M3-P03 | Calculation | Salary from Salary entries | Positive | No plan; Salary entries 30,000 + 25,000 | 1. Open the month | - | Salary ₹55,000 | Medium | TC-M3-008 |  |  |
| TC-M3-P04 | Calculation | Salary from latest earlier plan | Positive | No plan or entries in Dec; plans Sep 45,000, Nov 48,000 | 1. Open Dec 2026 | - | Salary ₹48,000 | Medium | TC-M3-009 |  |  |
| TC-M3-P05 | Calculation | Salary from profile income / zero | Positive | Nothing but profile income 50,000; then a user with nothing at all | 1. Open the month | - | ₹50,000; then ₹0 | Low | TC-M3-010, TC-M3-011 |  |  |
| TC-M3-N01 | Calculation | Fixed costs above salary | Negative | Salary 10,000; fixed 15,000 | 1. Open the month | - | Flexible ₹0 (never negative); no errors | High | TC-M3-004 |  |  |
| TC-M3-N02 | Calculation | Salary zero | Negative | Salary 0 | 1. Enter 0 as salary | 0 | All flexible limits ₹0; % of salary 0 (no NaN / Infinity) | High | BUD-09, TC-M3-003 |  |  |
| TC-M3-P06 | Split | Split adds up to 100% | Positive | Weights total 100 | 1. Open the month | - | "Flexible split adds up to 100%" | Medium | TC-M3-006 |  |  |
| TC-M3-N03 | Split | Split not 100% | Negative | Change Food % so total is 95 | 1. Edit Food % | Total 95 | Warning showing the actual total 95% | Medium | TC-M3-005 |  |  |
| TC-M3-N04 | Split | Category % out of range | Negative | On Budget Planner | 1. Enter Food % above 100 or below 0 | 140; -5 | Value limited to 0–100; totals recalculate | Medium | FRD §6.2 |  |  |
| TC-M3-N05 | Spending | Category over limit | Negative | Food limit 6,300; Food spent 7,000 | 1. Open the month | - | Food card red: "₹700 over · spent ₹7,000" | High | BUD-06, TC-M3-018 |  |  |
| TC-M3-P07 | Spending | Fixed category not over | Positive | Rent fixed 12,000; rent expense 12,000 | 1. Open the month | - | Rent limit ₹12,000; not over | Medium | TC-M3-017 |  |  |
| TC-M3-P08 | Save plan | Save plan for month | Positive | On Dec 2026 | 1. Set salary 60,000<br>2. Tap Save plan | 60000 | Toast "Budget plan saved for December 2026"; badge "Saved plan" | High | BUD-08, TC-M3-101 |  |  |
| TC-M3-P09 | Save plan | Saving one month does not change another | Positive | Dec plan saved | 1. Open Nov | - | Nov values unchanged | Medium | TC-M3-102 |  |  |
| TC-M3-P10 | Save plan | Reset to ₹0 | Positive | Plan saved | 1. Tap Reset to ₹0 | - | Salary 0, default %; toast "Budget reset to ₹0 — enter your salary" | Medium | BUD-09, TC-M3-103 |  |  |
| TC-M3-N06 | Save plan | Unsaved edits discarded on month change | Negative | On Dec | 1. Edit salary<br>2. Change to Nov without saving<br>3. Return to Dec | Salary 70,000 (unsaved) | Edit discarded; saved value shown | Medium | FRD §6.2, TC-M3-104 |  |  |
| TC-M3-N07 | Save plan | Invalid salary text | Negative | On Budget Planner | 1. Type non-numeric / negative salary | "abc"; "-100" | No error and no crash; counts as ₹0 for the maths (flexible ₹0); on leaving the field it shows 0. Only whole rupees ≥ 0 are saved | Medium | FRD §6.2, D-17, M3-LLD §5 |  |  |
| TC-M3-P11 | Onboarding link | Ready card Add rent / EMI | Positive | Just finished onboarding | 1. Tap "Add rent / EMI" | - | Opens #settings/fixed; card gone | Low | ONB-06, TC-M3-106 |  |  |
| TC-M3-P12 | Fixed link | New fixed expense reduces flexible | Positive | Add fixed 5,000 from current month in Settings | 1. Reopen Budget Planner | - | Fixed total +₹5,000; flexible −₹5,000 | Medium | WF-06, TC-M3-108 |  |  |
| TC-M3-P13 | Sync | Latest save wins across devices | Positive | Device A saves 50,000, then B saves 55,000 | 1. Let both sync | - | Both devices show ₹55,000 | Medium | ADR-018, TC-M3-107 |  |  |
| TC-M3-P14 | Usability | Recalculation while typing | Positive | Mid-range phone | 1. Type salary quickly | - | Recalculates after typing stops; cursor not moved; no lag > 300 ms | Low | BUD-02, TC-M3-201 |  |  |
