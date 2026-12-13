# M2 Dashboard — Test Cases

Version 1.0 · 14 December 2026 · Baseline: Google Drive design (ADR-001). Spec Ref points to [Test-Spec](../../Test-Spec/M2-Test-Spec.md), FRD and BRD IDs.

Positive: 13 · Negative: 8 · Total: 21

| TC ID | Feature / Screen | Scenario | Type | Preconditions | Steps | Test Data | Expected Result | Priority | Spec Ref | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-M2-P01 | Filters | Default filter is current month | Positive | Onboarded user with data; today 13 Dec 2026 | 1. Open Dashboard | - | View by Month, December 2026, all categories, Type All | High | DSH-01, TC-M2-001 |  |  |
| TC-M2-P02 | Filters | Switch month updates without reload | Positive | Data in Nov and Dec 2026 | 1. Change Month from Dec to Nov | Month Nov 2026 | KPIs and charts show November only; no page reload; update ≤ 300 ms | High | DSH-09, TC-M2-101 |  |  |
| TC-M2-N01 | Filters | Date range entered in reverse | Negative | On Dashboard | 1. View by Date range<br>2. From 20 Dec 2026, To 5 Dec 2026 | From 2026-12-20, To 2026-12-05 | No error; range swapped to 5 Dec – 20 Dec | Medium | FRD §5, TC-M2-001 |  |  |
| TC-M2-P03 | Filters | Category chips filter | Positive | Entries in Food, Petrol, Shopping | 1. Select chips Food and Petrol | Food, Petrol | Only Food and Petrol counted in KPIs and charts; no chips = all | Medium | DSH-01, TC-M2-004 |  |  |
| TC-M2-P04 | Filters | Year view lists only years with data | Positive | Entries in 2024 and 2026 | 1. View by Year<br>2. Open Year select | - | Options 2026, 2025 (if known in Drive), 2024; current year always present | Low | TC-M2-003 |  |  |
| TC-M2-P05 | Filters | Older year not on device | Positive | 2024 data only in Google Drive | 1. View by Year<br>2. Select 2024 | Year 2024 | Note "Loading 2024…", then 2024 figures shown | Medium | TC-M2-106 |  |  |
| TC-M2-N02 | Filters | Older year fails to load offline | Negative | Offline; 2024 not on device | 1. Select Year 2024 | Year 2024 | Note "Couldn't load 2024 — showing data on this device"; other widgets still render | Medium | TC-M2-107 |  |  |
| TC-M2-P06 | KPIs | Income, Spent, Saved and rate | Positive | Dec: income 50,000; expenses 7,000 + 2,000 + fixed rent 15,000 | 1. Open Dashboard for Dec 2026 | - | Income ₹50,000; Spent ₹24,000; Saved ₹26,000; rate 52% | High | DSH-03, TC-M2-008 |  |  |
| TC-M2-N03 | KPIs | No income in period | Negative | Spent 3,000, no income | 1. Open Dashboard | - | Saved −₹3,000; rate 0% (no NaN / Infinity) | High | DSH-03, TC-M2-009 |  |  |
| TC-M2-N04 | KPIs | Loans are not income or spending | Negative | To receive, To pay and Saving entries in period | 1. Open Dashboard | - | They are not counted in Income or Spent | Medium | TC-M2-011 |  |  |
| TC-M2-P07 | KPIs | To receive ignores period filters | Positive | Open receivables 5,000 (due 15 Dec), 3,000 (due 10 Dec), 2,000 (no due); one settled 9,000; filter Food | 1. Open Dashboard | - | To receive ₹10,000, count 3, next due 10 Dec shown overdue; settled loan not counted | High | DSH-05, TC-M2-013 |  |  |
| TC-M2-P08 | Widgets | Spending by category doughnut | Positive | Expenses Rent 15,000, Food 7,000, Petrol 2,000 | 1. Open Dashboard | - | Rent 63%, Food 29%, Petrol 8%, sorted by amount | Medium | DSH-04, TC-M2-015 |  |  |
| TC-M2-N05 | Widgets | Deleted category shown as Uncategorised | Negative | Expenses using two deleted categories | 1. Open Dashboard | - | One row "Uncategorised" with their total | Medium | CAT-05, TC-M2-016 |  |  |
| TC-M2-P09 | Widgets | Budget used: over and near limit | Positive | Dec plan salary 50,000, fixed 15,000, Food 18%; Food spent 7,000; Petrol 81% used | 1. Open Dashboard in Month view | - | Food 111% in red (over); Petrol amber (near); Rent 100% not over | High | DSH-04, TC-M2-019, TC-M2-020 |  |  |
| TC-M2-N06 | Widgets | Budget widget in Year or Range view | Negative | View by Year | 1. Look at Budget used by category | - | Message "Switch to Month view to compare spending with budget limits." | Low | TC-M2-021 |  |  |
| TC-M2-P10 | Widgets | Fixed, coming up | Positive | Today 13 Dec; fixed day 5 posted, day 20 not posted, one paused | 1. Open Dashboard<br>2. Tap Manage | - | Only the day-20 item listed; Manage opens #settings/fixed | Medium | DSH-06, TC-M2-024, TC-M2-110 |  |  |
| TC-M2-P11 | Insights | Insight cards (max 4) | Positive | Month view with 3 categories over budget and fixed costs | 1. Open Dashboard | - | Exactly 4 cards; e.g. "Food: over budget" — "₹700 extra · ₹7,000 / ₹6,300" | Medium | DSH-07, TC-M2-025, TC-M2-026 |  |  |
| TC-M2-N07 | Insights | No data for insights | Negative | No entries in period, no history | 1. Open Dashboard | - | "No insights yet" | Low | TC-M2-029 |  |  |
| TC-M2-P12 | Empty state | Load sample data | Positive | New account with no entries | 1. Tap "Load sample data" | - | Toast "Sample data loaded"; empty card gone; 12 months of sample data shown | High | DSH-08, TC-M2-102 |  |  |
| TC-M2-N08 | Read-only | Dashboard has no edit controls | Negative | Dashboard with data | 1. Look for add, edit, delete or mark-settled controls | - | None present; "Load sample data" not shown when data exists | High | FR-10, TC-M2-105 |  |  |
| TC-M2-P13 | Theme & language | Charts follow theme and language | Positive | Dashboard with data | 1. Switch to dark<br>2. Switch language to German | - | Charts redraw with dark colours and German labels; no duplicate charts | Low | TC-M2-109, TC-M2-204 |  |  |
