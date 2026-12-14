# Spec Delta: dashboard

## Purpose

Gives the signed-in user a read-only overview of a chosen period: income, spending, savings, loans, budget use, upcoming fixed costs and short insights, all computed on the device.

## ADDED Requirements

### Requirement: Dashboard route
When the user is onboarded, the route `#dashboard` SHALL render screen S4 inside the app shell, not the placeholder, with a level-one heading "Dashboard". (DSH-01, D-04; TC-M2-101; QA TC-M2-P01)

#### Scenario: Dashboard opens
- **WHEN** an onboarded user opens `#dashboard`
- **THEN** S4 is shown with the heading "Dashboard" and no placeholder

### Requirement: Read-only screen
S4 SHALL have no control that creates, edits, deletes or settles data. The only write is "Load sample data" on the empty state. (FR-10; TC-M2-105; QA TC-M2-N08)

#### Scenario: Dashboard with data (TC-M2-N08, TC-M2-105)
- **WHEN** S4 shows data
- **THEN** there is no add, edit, delete or mark-settled control, no "Load sample data" button, and nothing is written

### Requirement: View by period
S4 SHALL offer "View by" Month, Date range and Year, defaulting to the current month on first open, with inputs "Month", "From" and "To", or "Year". An empty input takes its default: current month, 1st of the month, today, current year. (DSH-01, FRD §5; TC-M2-001, 002, 007; QA TC-M2-P01, N01)

#### Scenario: Defaults (TC-M2-P01, TC-M2-001)
- **WHEN** S4 is first opened on 2026-12-13
- **THEN** View by is Month, December 2026, "All categories" and "All types"

#### Scenario: Reversed range (TC-M2-N01, TC-M2-001)
- **WHEN** From is 2026-12-20 and To is 2026-12-05
- **THEN** the range is 5 December to 20 December with no error

#### Scenario: Month boundaries (TC-M2-002, TC-M2-007)
- **WHEN** Month 2026-12 is chosen
- **THEN** only live entries dated 2026-12-01 to 2026-12-31 are counted, and February 2028 ends on the 29th

### Requirement: Year options
The Year select SHALL list the years that have live data, the years known to be in Drive and the current year, newest first. (FRD §5; TC-M2-003; QA TC-M2-P04)

#### Scenario: Years with data (TC-M2-P04, TC-M2-003)
- **WHEN** there are entries in 2024 and 2026, only a deleted entry in 2022, and 2025 is known in Drive
- **THEN** the options are 2026, 2025, 2024

#### Scenario: New account (TC-M2-003)
- **WHEN** there is no data at all
- **THEN** the only option is the current year

### Requirement: Category and type filters
S4 SHALL offer category chips for all live categories, with "All categories" on when none is picked and `aria-pressed` on each chip, and a "Type" select of "All types" plus each live type. A deleted category or type SHALL drop out of the filter. (DSH-01; TC-M2-004, 005, 006; QA TC-M2-P03)

#### Scenario: Category chips (TC-M2-P03, TC-M2-004)
- **WHEN** the user picks Food and Petrol
- **THEN** only Food and Petrol entries count in the tiles and charts, and with no chip picked all entries count

#### Scenario: Type select (TC-M2-005)
- **WHEN** a type is chosen
- **THEN** only entries of that type are counted, and "All types" counts them all

#### Scenario: Deleted ids (TC-M2-006)
- **WHEN** the filter holds a category or type that has since been deleted
- **THEN** the category is dropped and the type becomes "All types"

### Requirement: Filter changes update in place
A filter change SHALL update every figure from data already in memory, without a page reload or a new storage read, within 300 ms for 12 months of data. A theme or language change SHALL keep the filters. (DSH-09, NFR-01; TC-M2-031, 101, 201; QA TC-M2-P02)

#### Scenario: Change month (TC-M2-P02, TC-M2-101)
- **WHEN** the user changes Month from December to November 2026
- **THEN** tiles and charts show November only and the page does not reload

#### Scenario: Recompute budget (TC-M2-031)
- **WHEN** 3,000 entries over 12 months are recomputed in Year view
- **THEN** one full recompute takes under 50 ms in Node

#### Scenario: Filters survive theme switch
- **WHEN** the user picks Year view and then switches theme or language
- **THEN** Year view is still selected

### Requirement: Data changes are shown
When data changes on the device, by a local write or a sync merge, S4 SHALL recompute its figures from the new data. (DSH-09, ADR-009; TC-M2-104, 106)

#### Scenario: Sync brings new entries
- **WHEN** a sync merge adds an entry in the shown period
- **THEN** the figures include it

### Requirement: Income, Spent and Saved tiles
The tiles "Income", "Spent" and "Saved" SHALL show, for the filtered entries, income, expenses including auto-added fixed costs, and their difference. Loans and savings entries SHALL not count, and deleted records SHALL be ignored. Saved is green when 0 or more and red below 0. (DSH-03; TC-M2-008, 011; QA TC-M2-P06, N04)

#### Scenario: Worked example (TC-M2-P06, TC-M2-008)
- **WHEN** December has income 50,000 and expenses 7,000, 2,000 and fixed rent 15,000
- **THEN** the tiles show Income ₹50,000, Spent ₹24,000, Saved ₹26,000

#### Scenario: Loans and savings (TC-M2-N04, TC-M2-011)
- **WHEN** the period holds receivable, payable and saving entries
- **THEN** none of them is in Income or Spent

### Requirement: Period on tile labels
The "Income" and "Spent" tile labels SHALL show the period: the month and year in Month view ("December 2026"), the year in Year view ("2026"), and "<day> <Mon> – <day> <Mon>" of From and To in Date range view. (M2-LLD §4.2)

#### Scenario: Period on the labels
- **WHEN** Month is 2026-12, then View by is Year 2026, then a range from 2026-12-05 to 2026-12-20
- **THEN** the Income and Spent labels show "December 2026", then "2026", then "5 Dec – 20 Dec"

### Requirement: Savings rate
Under "Saved", S4 SHALL show "Savings rate <rate>%", saved divided by income as a whole percent, 0 when there is no income and never below −999. (DSH-03; TC-M2-009, 010; QA TC-M2-N03)

#### Scenario: Worked example
- **WHEN** income is 50,000 and saved is 26,000
- **THEN** it shows "Savings rate 52%"

#### Scenario: No income (TC-M2-N03, TC-M2-009)
- **WHEN** spent is 3,000 and there is no income
- **THEN** Saved is −₹3,000 and it shows "Savings rate 0%"

#### Scenario: Floor (TC-M2-010)
- **WHEN** income is 10 and spent is 5,000
- **THEN** the rate is −999%

### Requirement: To receive and To pay tiles
The tiles "To receive" and "To pay" SHALL total all open loans of that kind from all time, whatever the filters. The note SHALL be "<count> open · due <date>", "<count> open · overdue <date>" in red, or "<count> open" when no open loan has a due date. (DSH-05, WF-04; TC-M2-012, 013; QA TC-M2-P07)

#### Scenario: All-time total (TC-M2-P07, TC-M2-013)
- **WHEN** open receivables are 5,000 (due 15 Dec), 3,000 (due 10 Dec) and 2,000 (no due date), one of 9,000 is settled, today is 13 Dec and the filter is Food
- **THEN** To receive shows ₹10,000 with "3 open · overdue 10 Dec" in red

#### Scenario: Due today is not overdue (TC-M2-012)
- **WHEN** an open loan is due today
- **THEN** it is not shown as overdue

### Requirement: Loan lists
S4 SHALL list the open loans under "To receive" and "To pay", sorted by due date with no-due-date last, then by entry date. Settled loans SHALL NOT be listed. A row SHALL read "<person> · due <date>", "<person> · overdue <date>" in red, or the name only. An empty list SHALL show "Nothing to receive" or "Nothing to pay". (DSH-05; TC-M2-013, 014; QA TC-M2-P07)

#### Scenario: Order and overdue (TC-M2-013)
- **WHEN** open receivables are due 15 Dec, 10 Dec and not at all
- **THEN** the order is 10 Dec (red, overdue), 15 Dec, then the one with no due date

#### Scenario: No payables (TC-M2-014)
- **WHEN** there are no open payables
- **THEN** To pay is ₹0 and the list shows "Nothing to pay"

### Requirement: Spending by category
"Spending by category" SHALL show a doughnut of the filtered expenses and a legend "<name> ₹<amount> · <pct>%" sorted by amount, top 7. Deleted or unknown categories SHALL form one row "Uncategorised". With no expenses it SHALL show "No spending". (DSH-04, CAT-05; TC-M2-015, 016; QA TC-M2-P08, N05)

#### Scenario: Sorted shares (TC-M2-P08, TC-M2-015)
- **WHEN** expenses are Rent 15,000, Food 7,000 and Petrol 2,000
- **THEN** the legend reads Rent 63%, Food 29%, Petrol 8%

#### Scenario: Deleted categories (TC-M2-N05, TC-M2-016)
- **WHEN** expenses use two deleted categories
- **THEN** one "Uncategorised" row holds their total

### Requirement: Income vs spending trend
"Income vs spending" SHALL show "Income" and "Spent" bars with a "Saved" line, per day in Month and Date range view and per month in Year view or for ranges over 400 days. The subtitle SHALL be "Day by day", "Month by month, <year>" or "Month by month". (DSH-04, FRD §5, OP-M2-1; TC-M2-017, 018)

#### Scenario: Month view (TC-M2-017)
- **WHEN** December 2026 has income 50,000 on the 1st and an expense 2,000 on the 5th
- **THEN** there are 31 days, with Saved −2,000 on the 5th

#### Scenario: Year and long range (TC-M2-018)
- **WHEN** Year 2026 is shown, or the range 2025-01-01 to 2026-12-13
- **THEN** the points are months (12 and 24), each Saved being Income minus Spent

#### Scenario: Range across New Year
- **WHEN** the range is 2025-12-30 to 2026-01-02
- **THEN** there are four days, in order

### Requirement: Budget used by category
In Month view, "Budget used by category" SHALL show "₹<spent> / ₹<limit> · <pct>%" per expense category with a limit in the month's plan. Row spending SHALL honour the category and type filters, while salary and limits come from the unfiltered month. Rows are ordered with over-budget rows of limit 0 first, then highest percent first, with "Salary ₹X · fixed ₹Y · flexible ₹Z" from the plan and a "Fixed" pill on fixed categories. (DSH-04, ADR-010; TC-M2-019, 022)

#### Scenario: Worked example (TC-M2-019)
- **WHEN** salary is 50,000, fixed rent 15,000, Food 18%, Food spent 7,000 and Rent spent 15,000
- **THEN** Food shows ₹7,000 / ₹6,300 · 111% and Rent ₹15,000 / ₹15,000 · 100% with the "Fixed" pill

#### Scenario: Category filter (TC-M2-022)
- **WHEN** only Food is picked
- **THEN** only the Food row is shown and the salary figure is unchanged

#### Scenario: Type filter
- **WHEN** a type is picked that none of the Food expenses has
- **THEN** the Food row shows ₹0 spent, and the salary figure and Food limit are unchanged

#### Scenario: Zero limit sorts first
- **WHEN** one row has limit 0 and ₹500 spent and another is at 111%
- **THEN** the limit 0 row is listed first

### Requirement: Budget colours
A budget row SHALL be red when spending is above its limit, and amber when it is at 80% or more, not above the limit and not a fixed category. The bar SHALL be no wider than 100%. (DSH-04, OP-M2-6; TC-M2-019, 020, 023, 202; QA TC-M2-P09)

#### Scenario: Over and near (TC-M2-P09, TC-M2-019, TC-M2-020)
- **WHEN** Food is at 111%, Petrol at 81% and Rent (fixed) at 100%
- **THEN** Food is red, Petrol amber, Rent neither

#### Scenario: Zero limit (TC-M2-023)
- **WHEN** salary is 0 and Food spent is 500
- **THEN** the Food limit is ₹0, percent 0 and the row is red

### Requirement: Budget widget outside Month view
In Date range and Year view the widget SHALL show "Switch to Month view to compare spending with budget limits." (DSH-04; TC-M2-021; QA TC-M2-N06)

#### Scenario: Year view (TC-M2-N06, TC-M2-021)
- **WHEN** View by is Year
- **THEN** that message is shown and no budget rows

### Requirement: Fixed, coming up
"Fixed, coming up" SHALL list this month's active fixed costs not yet added (name, "auto-adds on <day> <Mon>", amount), where "<day> <Mon>" is this month's posting date (a day past the month's end becomes its last day), sorted by day then name, whatever the filter, and SHALL be hidden when empty. A cost whose entry for this month was added and then deleted SHALL NOT be listed. (DSH-06, ADR-012, D-21; TC-M2-024; QA TC-M2-P10)

#### Scenario: Only the unposted one (TC-M2-P10, TC-M2-024)
- **WHEN** today is 2026-12-13, the day-5 cost is posted, the day-20 cost is not, one is paused, one ended in November and the filter is June
- **THEN** only the day-20 cost is listed

#### Scenario: Short month
- **WHEN** today is 2027-02-10 and a cost with day 31 is not yet added
- **THEN** it shows "auto-adds on 28 Feb"

#### Scenario: Posted last month only
- **WHEN** a cost has an auto-added entry for last month and none for this month
- **THEN** it is listed

#### Scenario: Deleted auto-post
- **WHEN** the user deleted this month's auto-added entry of a fixed cost
- **THEN** that cost is not listed

#### Scenario: Nothing left
- **WHEN** every fixed cost of this month is added
- **THEN** the section is hidden

### Requirement: Manage fixed expenses
The "Manage" button in "Fixed, coming up" SHALL open `#settings/fixed`. (DSH-06; TC-M2-110; QA TC-M2-P10)

#### Scenario: Manage (TC-M2-110)
- **WHEN** the user taps "Manage"
- **THEN** the route becomes `#settings/fixed`

### Requirement: Smart insights
"Smart insights" SHALL show at most 4 cards, taken in the order of the insight requirements below, or "No insights yet" when none applies. (DSH-07; TC-M2-025, 029; QA TC-M2-P11, N07)

#### Scenario: Four cards (TC-M2-P11, TC-M2-025)
- **WHEN** 3 categories are over budget, there are fixed costs and further candidates
- **THEN** exactly 4 cards show: two over budget (highest percent first), Top category, Fixed costs

#### Scenario: Nothing to say (TC-M2-N07, TC-M2-029)
- **WHEN** the period has no entries and there is no history
- **THEN** it shows "No insights yet"

### Requirement: Spending insights
The cards SHALL follow this order: (1) Month view, up to two non-fixed categories over budget: "<Category>: over budget", "₹<over> extra · ₹<spent> / ₹<limit>". (2) "Top category: <Category>", "₹<amount> · <pct>% of spending". (3) Month view with salary and fixed costs: "Fixed costs: <n>% of salary", "₹<total> · <fixed names joined by ', '>". (DSH-07; TC-M2-025, 026)

#### Scenario: Over budget card (TC-M2-P11, TC-M2-026)
- **WHEN** Food spent is 7,000 against a limit of 6,300
- **THEN** a card reads "Food: over budget", "₹700 extra · ₹7,000 / ₹6,300"

#### Scenario: Worked example
- **WHEN** Rent is 15,000 of 24,000 spending, salary 50,000 and the only fixed cost is "House rent" 15,000
- **THEN** cards read "Top category: Rent", "₹15,000 · 63% of spending" and "Fixed costs: 30% of salary", "₹15,000 · House rent"

### Requirement: Savings change insight
(4) When both of the last two completed months have income, whatever the filter, a card SHALL read "Savings up", "Savings down" or "Savings steady", with "<Month YYYY>: <a>% · <Month YYYY>: <b>%", later month first. (DSH-07, OP-M2-8; TC-M2-027)

#### Scenario: Savings up (TC-M2-027)
- **WHEN** October's rate is 20% and November's 25%
- **THEN** the card reads "Savings up", "November 2026: 25% · October 2026: 20%"

#### Scenario: January
- **WHEN** today is 2027-01-05
- **THEN** December 2026 and November 2026 are compared

### Requirement: Near limit insight
The order SHALL continue: (5) Month view, up to two near-limit categories: "<Category>: <pct>% used", "₹<left> left", in the current month adding " · ₹<per day> a day · <days> days to go". (DSH-07; TC-M2-028)

#### Scenario: Month with a near limit and a loan (TC-M2-028)
- **WHEN** Petrol has spent 1,700 of 2,000 and Arun K owes 5,000 due 15 Dec, on 2026-12-13
- **THEN** cards include "Petrol: 85% used", "₹300 left · ₹15 a day · 19 days to go" and "Arun K owes you ₹5,000", "Due · 15 Dec"

### Requirement: Loan and one-off insights
The cards SHALL end with these two, after the near-limit ones. (6) For the open receivable with the earliest due date, whatever the filter, and no card if no open receivable has a due date: "<person> owes you ₹<amount>", "Due · <date>" or "Overdue · <date>". (7) For the largest expense in the filtered period without `fixedId`: "Biggest one-off expense", "₹<amount> · <Category> · <date>". (DSH-07; TC-M2-028)

#### Scenario: No due date
- **WHEN** open receivables exist but none has a due date
- **THEN** no "owes you" card is shown

#### Scenario: Biggest one-off (TC-M2-028)
- **WHEN** Year view has expenses of 900 (not fixed) and 15,000 (fixed)
- **THEN** "Biggest one-off expense" shows ₹900

### Requirement: Charts follow theme and language
Charts SHALL be redrawn, never duplicated, on a theme or language change and removed when S4 is left, with translated series labels, the theme's colours, money in the user's currency and no animation under reduced motion. Each chart SHALL have an accessible label. (ADR-009, LNG-02, NFR-03; TC-M2-109, 202, 203, 204; QA TC-M2-P13)

#### Scenario: Dark mode and German (TC-M2-P13, TC-M2-109)
- **WHEN** the user switches to dark, then to German, then opens another screen
- **THEN** both charts are redrawn each time with dark colours and translated labels, and none remains after leaving

#### Scenario: Redraw before the charts have loaded (TC-M2-109)
- **WHEN** S4 is redrawn again before the chart code has loaded
- **THEN** each chart area holds one chart and no error occurs

#### Scenario: Charts cannot load
- **WHEN** the chart code fails to load
- **THEN** the tiles, legends and lists still render

### Requirement: Older years load on demand
When S4 needs a year known in Drive but not on the device, for the shown period or for loans, it SHALL request it once per session unless that request failed, and show "Loading <year>…" (announced politely) until it arrives. (DP §6.4, OP-M2-9; TC-M2-106, 107; QA TC-M2-P05, N02)

#### Scenario: Older year arrives (TC-M2-P05, TC-M2-106)
- **WHEN** the user selects Year 2024 and it is only in Drive
- **THEN** "Loading 2024…" shows, then the 2024 figures with no note

#### Scenario: Range across years
- **WHEN** the range is 2025-12-20 to 2026-01-10
- **THEN** both years are requested as needed

### Requirement: Year load failure
A failure SHALL show "Couldn't load <year> — showing data on this device" and keep the rest working, and the failed year SHALL be requested again on a later filter change. There is one note per year, for background loads too. (DP §6.4, OP-M2-9)

#### Scenario: Offline (TC-M2-N02, TC-M2-107)
- **WHEN** 2024 cannot be loaded
- **THEN** "Couldn't load 2024 — showing data on this device" shows and the other widgets still render

### Requirement: Loans from older years
On the first S4 open of a session, every known older year SHALL be loaded in the background so that To receive and To pay cover all time, with the loading and failure notes of "Older years load on demand" for each year. (DSH-05, OP-M2-2; TC-M2-108)

#### Scenario: Loan only in 2025 (TC-M2-108)
- **WHEN** an open loan is stored only in the 2025 file and S4 is first opened
- **THEN** "Loading 2025…" shows, and after the year loads, To receive includes it

#### Scenario: Background load fails
- **WHEN** the background load of 2025 fails and the user later changes a filter
- **THEN** "Couldn't load 2025 — showing data on this device" shows, and 2025 is requested again on that change

### Requirement: Empty state
When there is no live entry and no known year is still unloaded, S4 SHALL show "Your account has no data yet", "Add entries in the Financial Tracker, or load sample data to explore." and the button "Load sample data". (DSH-08, OP-M2-13; TC-M2-029; QA TC-M2-P12)

#### Scenario: Only deleted entries (TC-M2-029)
- **WHEN** every entry is deleted and no older year exists
- **THEN** the empty state is shown

#### Scenario: Data only in Drive (TC-M2-029)
- **WHEN** nothing is on the device but 2024 is known and not yet loaded
- **THEN** no empty state and no sample button are shown

### Requirement: Load sample data
"Load sample data" SHALL check again that the account is empty, then save 12 months of sample entries and fixed costs ending today, as ordinary synced records, and toast "Sample data loaded". The button SHALL be disabled while saving. (DSH-08, DP Q1, OP-M2-10; TC-M2-102, 103, 104; QA TC-M2-P12)

#### Scenario: Load (TC-M2-P12, TC-M2-102)
- **WHEN** a new account taps "Load sample data"
- **THEN** the data is saved and queued for sync, "Sample data loaded" shows and the empty state goes

#### Scenario: Early in the year (TC-M2-103)
- **WHEN** today is 2026-03-10
- **THEN** sample entries also fall in 2025

#### Scenario: Data arrived meanwhile (TC-M2-104)
- **WHEN** another device's entries arrive before the tap completes
- **THEN** nothing is written and the synced data is shown

### Requirement: Sample data content
Sample data SHALL cover 12 months with no date after today, a salary of ₹60,000 in the first 4 months and ₹65,000 after, two fixed costs with their past auto-added entries, 4 open receivables (one overdue) and 2 open payables, using live categories only and no demo accounts. Every date SHALL derive from the given today, open-ended fixed costs SHALL have no end month (`until` is null) so that they are active this month, and entries SHALL carry no user or skip fields. (DP Q1; TC-M2-030)

#### Scenario: Repeatable content (TC-M2-030)
- **WHEN** sample data is generated twice for 2026-12-13
- **THEN** both are the same apart from generated ids, covering 2026-01 to 2026-12, with fixed entry ids `e-fix-<fixedId>-<YYYY-MM>`

#### Scenario: Fixed costs are active
- **WHEN** sample data is generated for 2026-12-13
- **THEN** both "House rent" and "Car loan EMI" are active fixed costs of December 2026

### Requirement: Sample load failure
If saving sample data fails, S4 SHALL toast "Couldn't save. Try again.", enable the button again and keep the records already saved. (DSH-08, D-30; TC-M2-102)

#### Scenario: Write fails part way
- **WHEN** a save fails during the sample load
- **THEN** "Couldn't save. Try again." shows and the saved records are displayed

### Requirement: Safe and accessible rendering
Names typed by the user SHALL be shown as plain text and never translated or run as markup. All interface text SHALL be translatable, and every control SHALL be usable by keyboard and screen reader. (ADR-019, ADR-020, NFR-03, NFR-07; TC-M2-203, 204)

#### Scenario: Markup in a name
- **WHEN** a person is named `<b>Ravi</b>`
- **THEN** that text is shown literally
