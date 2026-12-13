# Spec Delta: budget-planner

## Purpose

Turns a month's salary into a spending plan: fixed costs come off first and the flexible money is split across categories by percent, with one saved plan per month that other screens read.

## ADDED Requirements

### Requirement: One plan per month
A saved plan SHALL be stored as one record per month with id `b-YYYY-MM`, holding the month, salary and category percentages. Saving the same month again SHALL replace that record. (BUD-01, ADR-010, ADR-018; TC-M3-020; QA TC-M3-P09)

#### Scenario: Plan id (TC-M3-020)
- **WHEN** the plan for December 2026 is saved
- **THEN** its id is `b-2026-12`

#### Scenario: Saving one month does not change another (TC-M3-P09, TC-M3-102)
- **WHEN** December 2026 is saved and the user opens November 2026
- **THEN** November shows its own values, no "Saved plan" badge, and no `b-2026-11` record exists

### Requirement: Same plan saved on two devices
When two devices save the same month, the save with the newer `updatedAt` SHALL win after sync; a deleted (tombstoned) plan SHALL be ignored. (ADR-018; TC-M3-107, TC-M3-023; QA TC-M3-P13)

#### Scenario: Latest save wins (TC-M3-P13, TC-M3-107)
- **WHEN** device A saves `b-2026-12` with 50,000 and later device B saves it with 55,000
- **THEN** after merge in either order both devices show ₹55,000

### Requirement: Salary fallback chain
The month's salary SHALL be the saved plan's salary; else the sum of live income entries in category Salary in that month; else the salary of the latest earlier saved plan; else the profile monthly income; else 0. Deleted records SHALL be ignored. (FRD §6.1, OP-M3-2; TC-M3-007…011, TC-M3-023; QA TC-M3-P02, P03, P04, P05)

#### Scenario: Saved plan first (TC-M3-P02, TC-M3-007)
- **WHEN** the December plan has salary 40,000 and Salary entries total 55,000 in December
- **THEN** salary shows ₹40,000

#### Scenario: Salary entries (TC-M3-P03, TC-M3-008)
- **WHEN** there is no plan and Salary entries of 30,000 and 25,000 are dated in December, plus entries on 2026-11-30 and 2027-01-01
- **THEN** salary shows ₹55,000

#### Scenario: Latest earlier plan (TC-M3-P04, TC-M3-009)
- **WHEN** December has no plan or entries and plans exist for September (45,000) and November (48,000)
- **THEN** salary shows ₹48,000, and a later plan for February 2027 is never used

#### Scenario: Profile income then zero (TC-M3-P05, TC-M3-010, TC-M3-011)
- **WHEN** only profile income 50,000 exists, and then nothing at all exists
- **THEN** salary is ₹50,000, then ₹0

#### Scenario: Deleted plan ignored (TC-M3-023)
- **WHEN** the December plan is deleted and only profile income exists
- **THEN** salary is the profile income

### Requirement: Fixed costs for the month
Fixed costs SHALL be the live fixed expenses that are active, start on or before the month and have no end month or end on or after it; their sum is the fixed total and they are deducted first. (FIX-02, FRD §6.1; TC-M3-012, 013, 014, 108; QA TC-M3-P12)

#### Scenario: End month inclusive (TC-M3-012)
- **WHEN** a fixed cost runs from 2026-10 until 2026-12
- **THEN** it counts in December 2026 and not in January 2027

#### Scenario: Inactive or deleted (TC-M3-013)
- **WHEN** a fixed cost is inactive or deleted
- **THEN** it is not counted

#### Scenario: Open-ended (TC-M3-014)
- **WHEN** a fixed cost starts 2026-01 with no end month
- **THEN** it counts in May 2030

#### Scenario: New fixed expense reduces flexible (TC-M3-P12, TC-M3-108)
- **WHEN** a fixed cost of 5,000 starting this month is added
- **THEN** the fixed total rises by ₹5,000 and flexible money falls by ₹5,000

### Requirement: Category weights
Each live expense or saving category SHALL take the saved plan's percent for the month, else its default percent; only weights above 0 count. A saved 0 SHALL override a non-zero default, and a weight for a deleted category SHALL be skipped and not rendered. (FRD §6.1, LLD §3.4, §5; TC-M3-015, 016, 023)

#### Scenario: Default weights (TC-M3-015)
- **WHEN** there is no saved plan
- **THEN** Rent (default 0) and Salary (income) have no weight

#### Scenario: Saved weight wins (TC-M3-016)
- **WHEN** the saved plan sets Food to 25%
- **THEN** Food is 25% and Savings keeps its default 40%

#### Scenario: Saved zero
- **WHEN** the saved plan sets Food to 0%
- **THEN** Food has no flexible share

### Requirement: Flexible money and limits
Flexible money SHALL be max(0, salary − fixed total). Each category limit SHALL be its fixed cost plus round(flexible × weight ÷ 100) in whole rupees; a fixed category with no weight SHALL get its fixed cost. No value SHALL be negative, NaN or Infinity. (BUD-03, BUD-06, FRD §6.1, OP-M3-1, ADR-010; TC-M3-001, 003, 004, 017; QA TC-M3-P01, N01, N02, P07)

#### Scenario: Worked example (TC-M3-P01, TC-M3-001)
- **WHEN** December 2026 has salary 50,000, fixed Rent 15,000, Food 18%, Savings 40%
- **THEN** Flexible shows ₹35,000, Food ₹6,300, Savings ₹14,000 and Rent's limit is ₹15,000

#### Scenario: Fixed costs above salary (TC-M3-N01, TC-M3-004)
- **WHEN** salary is 10,000 and fixed costs are 15,000
- **THEN** Flexible is ₹0, no limit is below 0 and no error appears

#### Scenario: Salary zero (TC-M3-N02, TC-M3-003)
- **WHEN** the salary is 0
- **THEN** all flexible limits are ₹0, fixed categories keep their fixed cost, and every % of salary is 0 (no NaN / Infinity)

#### Scenario: Fixed category limit (TC-M3-P07, TC-M3-017)
- **WHEN** Rent fixed is 12,000 with no Rent weight
- **THEN** Rent's limit is ₹12,000

### Requirement: Salary breakdown
"Where your salary goes" SHALL show Fixed, Needs, Wants and Savings with ₹ and % of salary. Needs and Wants SHALL sum limits by group excluding categories with fixed costs; Savings SHALL sum saving limits. Rounding differences up to the number of categories are accepted. (BUD-04, FRD §6.1, OP-M3-3, OP-M3-4; TC-M3-022)

#### Scenario: Breakdown adds up (TC-M3-022)
- **WHEN** the worked example is shown
- **THEN** Fixed ₹15,000 + Needs ₹6,300 + Wants ₹14,700 + Savings ₹14,000 = ₹50,000

### Requirement: Max you can spend and per day
Max you can spend SHALL be the sum of expense category limits; each "/day" figure SHALL be the limit divided by the days in the month, rounded down. A percent of salary SHALL be 0 when salary is 0. (FRD §6.1, BUD-06; TC-M3-002, 003; QA TC-M3-P01)

#### Scenario: Per day (TC-M3-P01, TC-M3-002)
- **WHEN** Food's limit is ₹6,300 in December 2026
- **THEN** the Food card shows "₹203/day"; February 2028 has 29 days

### Requirement: Split check
When the weights sum to 100 the screen SHALL show "Flexible split adds up to 100%"; otherwise it SHALL show "Flexible split adds up to {n}% — make it 100%" with the actual total, announced politely to screen readers. (FRD §6.1, D-16; TC-M3-005, 006; QA TC-M3-P06, N03)

#### Scenario: Adds up (TC-M3-P06, TC-M3-006)
- **WHEN** weights total 100
- **THEN** the page shows "Flexible split adds up to 100%"

#### Scenario: Not 100 (TC-M3-N03, TC-M3-005)
- **WHEN** Food is changed to 13% so the total is 95
- **THEN** the page shows "Flexible split adds up to 95% — make it 100%"

### Requirement: Spent and over budget
Spent for a category SHALL be the sum of live expense entries in that category and month, including auto-posted fixed entries. When spent exceeds the limit the card SHALL show in red "₹X over · spent ₹Y". (BUD-06, FRD §6.1; TC-M3-017, 018; QA TC-M3-N05, P07)

#### Scenario: Over limit (TC-M3-N05, TC-M3-018)
- **WHEN** Food's limit is ₹6,300 and Food spent in December is ₹7,000 (a January entry is ignored)
- **THEN** the Food card is red with "₹700 over · spent ₹7,000"

#### Scenario: Fixed category not over (TC-M3-P07, TC-M3-017)
- **WHEN** Rent fixed is 12,000 and the Rent expense is 12,000
- **THEN** Rent's limit is ₹12,000 and it is not over

### Requirement: Fixed every month list
"Fixed every month" SHALL list each fixed cost with category, day, amount, % of salary and "Paid" when a live expense entry for that fixed cost is dated in the month, else "Upcoming". With no fixed costs it SHALL show an empty state. (BUD-05, FRD §6.1, LLD §3.8; TC-M3-019; QA TC-M3-P07)

#### Scenario: Paid (TC-M3-019)
- **WHEN** the auto-posted Rent entry `e-fix-f-1-2026-12` of 15,000 exists
- **THEN** the Rent row shows "Paid"

#### Scenario: Upcoming
- **WHEN** the only Rent entry is in November, or it is deleted
- **THEN** the Rent row shows "Upcoming"

### Requirement: Saving card hint
Saving category cards SHALL show "Move this on salary day — pay yourself first." in place of the spent bar. (BUD-07)

#### Scenario: Savings hint
- **WHEN** the Savings card is shown
- **THEN** it reads "Move this on salary day — pay yourself first."

### Requirement: Month picker
The month picker SHALL default to the current month. Changing the month SHALL discard unsaved edits and recompute from that month's data. (BUD-01, FRD §6.2; TC-M3-104; QA TC-M3-N06)

#### Scenario: Unsaved edits discarded (TC-M3-N06, TC-M3-104)
- **WHEN** salary is edited to 70,000 without saving, the user picks November and returns to December
- **THEN** the salary field shows the saved value 50000

### Requirement: Salary input
The salary input SHALL accept whole rupees ≥ 0. Text that is not a number or is negative SHALL count as 0 with no error; on blur the field SHALL be normalised, decimals truncated. Totals SHALL recompute 450 ms after typing stops without moving the cursor. (BUD-02, FRD §6.2, LLD §5, D-17; TC-M3-201; QA TC-M3-N07, P14)

#### Scenario: Invalid salary (TC-M3-N07)
- **WHEN** the user types "abc" or "-100"
- **THEN** no error appears, Flexible shows ₹0 and after blur the field shows 0

#### Scenario: Recalculation while typing (TC-M3-P14, TC-M3-201)
- **WHEN** the user types 60000 quickly
- **THEN** totals keep the old values while typing, update 450 ms after the last key (Flexible ₹45,000), and the cursor stays at the end

### Requirement: Category percent input
Each category percent SHALL be a whole number 0–100; values out of range SHALL be clamped and totals SHALL recompute live. (FRD §6.2; QA TC-M3-N04)

#### Scenario: Out of range (TC-M3-N04)
- **WHEN** the user enters 140, then -5, as Food %
- **THEN** the value becomes 100, then 0, and totals recalculate

### Requirement: Save plan
"Save plan" SHALL store the month's salary and percentages, show the badge "Saved plan" and the toast "Budget plan saved for <Month YYYY>", and queue the meta file for sync. Unsaved plans SHALL never be written. If saving fails, edits SHALL stay and the toast "Couldn't save. Try again." SHALL show. (BUD-08, FRD §6.2, ADR-010, D-30; TC-M3-101; QA TC-M3-P08)

#### Scenario: Save plan (TC-M3-P08, TC-M3-101)
- **WHEN** on December 2026 the user sets salary 60000 and taps "Save plan"
- **THEN** the toast reads "Budget plan saved for December 2026", the badge "Saved plan" shows, and `b-2026-12` holds salary 60,000

### Requirement: Reset to zero
"Reset to ₹0" SHALL save the month with salary 0 and the default percentages and show the toast "Budget reset to ₹0 — enter your salary", with no errors. (BUD-09, FRD §6.2; TC-M3-103; QA TC-M3-P10)

#### Scenario: Reset (TC-M3-P10, TC-M3-103)
- **WHEN** the user taps "Reset to ₹0"
- **THEN** salary shows 0, Food % shows 18, the toast reads "Budget reset to ₹0 — enter your salary" and no console error is logged

### Requirement: Initial plan from onboarding
Onboarding SHALL be able to build the first month's plan: id `b-YYYY-MM`, salary = the entered income, percentages = default percent of live expense and saving categories with percent above 0; the caller saves it. (ONB-05, WF-01 step 8; TC-M3-021)

#### Scenario: Initial plan (TC-M3-021)
- **WHEN** an initial plan is built for 2026-12 with income 50,000
- **THEN** it has id `b-2026-12`, salary 50,000 and percentages Food 18, Shopping 42, Savings 40

### Requirement: Budget route
Routes `#budget` and `#budget?ready=1` SHALL open the Budget Planner screen with heading "Budget Planner". (Overall LLD §6, D-04; TC-M3-105)

#### Scenario: Open budget
- **WHEN** an onboarded user opens `#budget`
- **THEN** the "Budget Planner" heading is shown

### Requirement: Budget ready card
When opened with `?ready=1` and not dismissed this session, the screen SHALL show "Your budget plan is ready" with "Add rent / EMI" (opens `#settings/fixed`) and "Got it". Either button SHALL dismiss the card until reload. (BUD-10, ONB-06, D-18; TC-M3-105, TC-M3-106; QA TC-M3-P11)

#### Scenario: Ready card shown (TC-M3-105)
- **WHEN** the user opens `#budget?ready=1`
- **THEN** "Your budget plan is ready" is shown; plain `#budget` does not show it

#### Scenario: Add rent / EMI (TC-M3-P11, TC-M3-106)
- **WHEN** the user taps "Add rent / EMI"
- **THEN** the route becomes `#settings/fixed` and on return to `#budget?ready=1` the card is gone

#### Scenario: Got it
- **WHEN** the user taps "Got it"
- **THEN** the card is gone

### Requirement: Manage fixed expenses link
"Manage fixed expenses" SHALL open `#settings/fixed`. (FRD §6.2)

#### Scenario: Manage link
- **WHEN** the user taps "Manage fixed expenses"
- **THEN** the route becomes `#settings/fixed`

### Requirement: Safe rendering and translation
All labels, months and toasts SHALL be translated through the dictionary; category and fixed names SHALL be rendered as escaped text, never as HTML; the screen SHALL make no network call of its own. (LNG-02, ADR-019, ADR-020, L1, L5; TC-M3-203)

#### Scenario: Name with markup
- **WHEN** a category is named `<b>x</b>`
- **THEN** the card shows the literal text `<b>x</b>`
