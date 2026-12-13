# Spec Delta: financial-tracker

## Purpose

Records income, expenses, savings and loans, keeps loans tracked until settled, and posts fixed monthly costs automatically once per month on every device. The rest of this delta is the behaviour contract for screen S6 (`#tracker`). Detailed design: [Docs/LLD/M4-LLD.md](../../../../../Docs/LLD/M4-LLD.md).

## ADDED Requirements

### Requirement: Tracker route
When the user is onboarded, the route `#tracker` SHALL render screen S6 inside the app shell, and it SHALL NOT render the placeholder. (TRK-01, FRD §7, D-04; TC-M4-101)

#### Scenario: Open the tracker (TC-M4-101)
- **WHEN** an onboarded user opens `#tracker`
- **THEN** the Financial Tracker screen shows the calendar, the totals strip, the entry form and the entry list

### Requirement: Calendar
The calendar SHALL start on Monday, SHALL mark today, and SHALL show a dot on each day that has live entries. Under it SHALL be the hint "Dot = day has entries. Pick a date to add an entry for it.". The ‹ and › buttons SHALL change the month. The selected day SHALL become today when the new month is the current month, and the 1st otherwise. (TRK-01, FRD §7.1; TC-M4-113)

#### Scenario: Month change
- **WHEN** the user taps › from December 2026 while today is 2026-12-13
- **THEN** January 2027 is shown with 1 Jan selected, and ‹ back to December selects 13 Dec

### Requirement: Month entry list
Picking any date SHALL show every live entry of that month. The list SHALL be titled "All entries · <Month YYYY>" and grouped by day, newest day first. Each group header SHALL read "<d Mon> · <Weekday>", plus " · Today" for today, with "Spent ₹X" for the day. Inside a day, entries SHALL be ordered newest change first. The selected day SHALL be highlighted. When nothing matches, the list SHALL read "No entries for these filters". (TRK-01, FRD §7.1; TC-M4-024, TC-M4-101, TC-M4-113; QA TC-M4-P10)

#### Scenario: Pick a date shows the whole month (TC-M4-P10, TC-M4-113)
- **WHEN** entries exist across March 2026 and the user picks 5 Mar 2026
- **THEN** every March 2026 entry is shown, grouped by day newest first, and 5 Mar is highlighted

#### Scenario: Day groups (TC-M4-024)
- **WHEN** the month has entries on 3, 5 and 10 Dec, with two of them on 10 Dec
- **THEN** the groups are ordered 10 Dec, 5 Dec, 3 Dec, and each group's "Spent" is the sum of its expenses

#### Scenario: Day header with weekday (TC-M4-101)
- **WHEN** an expense dated 2026-12-10 is shown
- **THEN** it appears under the header "10 Dec · Thu"

#### Scenario: Empty month
- **WHEN** the selected month has no entries
- **THEN** the list shows "No entries for these filters"

### Requirement: Totals strip
The totals strip SHALL show four figures:
- Income: the sum of the month's income entries.
- Spent: the sum of the month's expenses, including fixed entries.
- To receive: the sum of all open receivable loans, of any date.
- To pay: the sum of all open payable loans, of any date.

Savings SHALL NOT appear in the strip. Filters SHALL NOT change the totals. (TRK-02, FRD §7.1, OP-M4-3; TC-M4-022; QA TC-M4-P11)

#### Scenario: Month totals (TC-M4-022)
- **WHEN** December has income 50,000, expenses 3,000, a fixed expense of 12,000 and a saving of 5,000, there is an open receivable of 2,000 dated 2025-06, and there is a settled payable of 1,000
- **THEN** the strip shows Income ₹50,000, Spent ₹15,000, To receive ₹2,000 and To pay ₹0

### Requirement: Entry form
The form SHALL have these fields:
- Type, defaulting to Expense.
- Date, defaulting to the selected day.
- Category (see "Categories by type").
- For loans only: "Who owes you" (To receive) or "Whom you owe" (To pay), plus an optional "Due date".
- Note, at most 120 characters.
- "Amount (₹)", a whole number of at least 1.

(TRK-03, FRD §7.2; TC-M4-010, TC-M4-012)

#### Scenario: Loan fields only for loans
- **WHEN** the Type is To receive
- **THEN** "Who owes you" and "Due date" are shown, and they are hidden again for Expense

### Requirement: Categories by type
The Category list SHALL show only live categories whose kind matches the Type's kind, in list order, with the first one selected. When no category matches the Type, the form SHALL show "No categories for this type — add one in Settings". (TRK-03, FRD §7.2, OP-M4-4; TC-M4-010; QA TC-M4-P03)

#### Scenario: Type filters categories (TC-M4-P03, TC-M4-010)
- **WHEN** the Type is changed to Income, or to a user type that works as income
- **THEN** the Category list shows only income categories, such as Salary

#### Scenario: No matching category
- **WHEN** the Type's kind has no live category
- **THEN** "No categories for this type — add one in Settings" is shown and Add entry gives "Pick a category"

### Requirement: Add entry
"Add entry" SHALL save one valid entry with:
- an id of `e-` plus a random UUID
- the kind copied from the Type
- a numeric amount and a trimmed note
- empty person, due date, status and settled date for non-loans
- status `open` and an empty due date (when none is given) for loans

Then the view SHALL jump to the entry's month and day, reset the form, show the toast "Entry added" and queue the year file. (TRK-03, FRD §7.2, OP-M4-1; TC-M4-011, TC-M4-012, TC-M4-101; QA TC-M4-P01, P02, P04)

#### Scenario: Add an expense (TC-M4-P01, TC-M4-011, TC-M4-101)
- **WHEN** on 10 Dec 2026 the user adds Expense, Food, amount 450, note " Dinner "
- **THEN** a row appears under "10 Dec · Thu" with note "Dinner" and ₹450, the toast reads "Entry added", and `paisaflow-entries-2026.json` is queued

#### Scenario: Add a To receive loan (TC-M4-P02, TC-M4-012)
- **WHEN** the user adds To receive for "Ravi", due 20 Dec 2026, amount 2,000
- **THEN** the row shows Ravi and "due 20 Dec", the loan is stored with status `open`, and To receive rises by ₹2,000

#### Scenario: Note of exactly 120 characters (TC-M4-P04, TC-M4-008)
- **WHEN** a valid entry with a 120-character note is added
- **THEN** the toast reads "Entry added"

### Requirement: Entry validation
Validation SHALL report only the first failure, in this order:
1. "Pick a date" (not a real date)
2. "Pick a category" (not a live category of the Type's kind)
3. "Enter a name" (loan with blank person)
4. "Enter an amount" (not an integer > 0)
5. "Note can be up to 120 characters"

On failure: toast the message, focus the field, keep the input, save nothing. An invalid due date SHALL be saved as empty. (TRK-09, OP-M4-5; TC-M4-001…009; QA TC-M4-N01…N07)

#### Scenario: Invalid amount (TC-M4-N01, TC-M4-005, TC-M4-006)
- **WHEN** the amount is "", 0, -5 or 12.5
- **THEN** each attempt shows "Enter an amount" and nothing is saved

#### Scenario: Category missing (TC-M4-N02, TC-M4-003)
- **WHEN** Category is empty
- **THEN** "Pick a category" is shown

#### Scenario: Category does not match Type (TC-M4-N03, TC-M4-004)
- **WHEN** the Type is Income and the category is Food, which is an expense category
- **THEN** "Pick a category" is shown

#### Scenario: Invalid date (TC-M4-N04, TC-M4-001, TC-M4-002)
- **WHEN** the date is empty or 2026-02-30
- **THEN** "Pick a date" is shown

#### Scenario: Loan without person (TC-M4-N05, TC-M4-007)
- **WHEN** the Type is To receive and the person is only spaces
- **THEN** "Enter a name" is shown

#### Scenario: Note too long (TC-M4-N06, TC-M4-008)
- **WHEN** the note has 121 characters
- **THEN** "Note can be up to 120 characters" is shown

#### Scenario: Several errors show the first (TC-M4-N07, TC-M4-009)
- **WHEN** both category and amount are empty
- **THEN** only "Pick a category" is shown

### Requirement: Edit entry
Edit SHALL load the row into the form with the title "Edit entry", a "Save changes" button and a Cancel button. Saving SHALL keep the id and the fixed-cost link. A settled loan SHALL keep its settled state. Changing a loan to a non-loan type SHALL clear the person, due date, status and settled date. On success the form SHALL show the toast "Entry updated". (TRK-04, FRD §7.2; TC-M4-013, TC-M4-015, TC-M4-016, TC-M4-102; QA TC-M4-P05)

#### Scenario: Edit amount (TC-M4-P05, TC-M4-013, TC-M4-102)
- **WHEN** the user edits the Food ₹450 row and saves amount 500
- **THEN** the title read "Edit entry" during the edit, the toast reads "Entry updated", and the same id now holds 500

#### Scenario: Settled loan keeps its state (TC-M4-015)
- **WHEN** the note of a settled loan is edited
- **THEN** it stays settled with the same settled date

#### Scenario: Loan changed to expense (TC-M4-016)
- **WHEN** a loan's Type is changed to Expense
- **THEN** person, due date, status and settled date are all empty

### Requirement: Edit into another year
Saving an entry with a date in a different year SHALL create a new `e-` id in the new year's file and SHALL leave a tombstone with the old id in the old year's file. Both writes SHALL happen in one step, and both year files SHALL be queued. The view SHALL jump to the new month. (TRK-04, ADR-011, OP-M7-2; TC-M4-014, TC-M4-104; QA TC-M4-P06)

#### Scenario: 30 Dec to 2 Jan (TC-M4-P06, TC-M4-014, TC-M4-104)
- **WHEN** an entry dated 2026-12-30 is edited to 2027-01-02 and saved
- **THEN** the 2026 file holds the old id as a tombstone, the 2027 file holds a live record with a new id, both files are queued, and S6 shows January 2027

### Requirement: Delete entry
Delete SHALL ask "Delete this entry?". For an entry linked to a fixed cost it SHALL instead ask "Delete this fixed entry for this month only? It will not be added again for this month.". Confirming SHALL keep a tombstone with the same id and date, remove the row and show the toast "Entry deleted". Cancel SHALL keep the row unchanged. (TRK-04, OP-M4-11, ADR-018; TC-M4-103, TC-M4-106; QA TC-M4-P07, N08, N11)

#### Scenario: Delete entry (TC-M4-P07, TC-M4-103)
- **WHEN** the user taps Delete and confirms "Delete this entry?"
- **THEN** the row is gone, the toast reads "Entry deleted", and the store holds `deleted: true` with the same id and date

#### Scenario: Cancel delete (TC-M4-N08)
- **WHEN** the user taps Delete and cancels the confirm
- **THEN** the row is kept unchanged

### Requirement: Save failure
When a local write fails while adding, saving changes, deleting or marking settled, S6 SHALL show the toast "Couldn't save. Try again.", keep the form input and leave the list unchanged. (LLD §6, D-30, ADR-002)

#### Scenario: Write fails
- **WHEN** the local database rejects the write for Add entry
- **THEN** the toast reads "Couldn't save. Try again.", the typed values stay in the form, and no row is added

### Requirement: Loan state
A loan's state SHALL be one of three:
- Settled, when its status is settled.
- Overdue, when it is open with a due date before today. The row shows "overdue <d Mon YYYY>" in red.
- Pending otherwise. The row shows "due <d Mon YYYY>", or "Pending" when there is no due date.

A loan with no due date SHALL never be overdue. A stored status of `pending` or empty SHALL be read as open. Entries that are not loans have no loan state. (TRK-05, WF-04, OP-M4-1, OP-M4-2; TC-M4-017…021; QA TC-M4-N09)

#### Scenario: Pending and overdue (TC-M4-018, TC-M4-019)
- **WHEN** today is 2026-12-13 and open loans are due 2026-12-20 and 2026-12-10
- **THEN** they are pending and overdue respectively

#### Scenario: No due date is never overdue (TC-M4-N09, TC-M4-020)
- **WHEN** an open loan dated long ago has no due date
- **THEN** it shows "Pending", not overdue

#### Scenario: Settled wins over a past due date (TC-M4-021)
- **WHEN** a settled loan has a due date in the past
- **THEN** it is settled

#### Scenario: Stray pending status (TC-M4-017)
- **WHEN** a restored loan has stored status `pending`
- **THEN** it is treated as open and counted in To receive or To pay

### Requirement: Loan cards and Net position
The "I will receive" and "I have to pay" cards SHALL each show their open total. Open loans SHALL be sorted by due date, earliest first, with loans that have no due date last. Settled loans SHALL follow, newest settled first, each showing "Settled on <d Mon YYYY>". An empty card SHALL show "All clear". A "Net position" card SHALL show To receive minus To pay. (TRK-05, FRD §7.1; TC-M4-023)

#### Scenario: Loan order (TC-M4-023)
- **WHEN** open receivables are due 12-20, none and 12-15, and one receivable is settled
- **THEN** the order is 12-15, 12-20, no due date, then the settled one

#### Scenario: Empty card
- **WHEN** there are no payable loans
- **THEN** "I have to pay" shows "All clear"

### Requirement: Mark settled
"Mark settled" on an open loan SHALL store status settled with today as the settled date. The toast SHALL read "Marked as received today" for To receive and "Marked as paid today" for To pay, and the totals SHALL update. (TRK-05, WF-04; TC-M4-110, TC-M4-111; QA TC-M4-P08, P09)

#### Scenario: Settle a To receive loan (TC-M4-P08, TC-M4-110)
- **WHEN** today is 13 Dec 2026, Ravi owes ₹2,000 due 10 Dec 2026, and the user taps Mark settled
- **THEN** before the tap the row shows "overdue 10 Dec 2026" in red and To receive includes ₹2,000; after the tap the toast reads "Marked as received today", the row shows "Settled on 13 Dec 2026", and To receive drops by ₹2,000

#### Scenario: Settle a To pay loan (TC-M4-P09, TC-M4-111)
- **WHEN** the user taps Mark settled on an open To pay loan
- **THEN** the toast reads "Marked as paid today"

### Requirement: Filters and search
The filter row SHALL offer a Type select (All plus the types), a Category select (All plus the categories), and a search box. The search text SHALL be trimmed and matched case-insensitively against the note, the person or the category name. Filters SHALL change only the list, never the totals. (TRK-07; TC-M4-025; QA TC-M4-P11)

#### Scenario: Filter and search (TC-M4-P11, TC-M4-025)
- **WHEN** the user filters by Food, and then searches " RAVI "
- **THEN** only Food rows show, then only rows whose note, person or category contains "ravi", and the totals strip is unchanged

### Requirement: Entry row
Each row SHALL show these parts:
- the category icon and name, or "Uncategorised" when the category or type no longer exists
- the note and, for loans, the person and the loan text
- the Type pill
- the amount, as a green `+` for income and a red `−` for expense
- a "Fixed" badge when the entry came from a fixed cost
- Edit and Delete buttons

Editing an entry whose category no longer exists SHALL require picking a valid category. (FRD §7.1, LLD §6; TC-M4-036, TC-M4-105)

#### Scenario: Deleted category (TC-M4-036)
- **WHEN** an entry's category has been deleted
- **THEN** the row shows "Uncategorised"

### Requirement: Fixed cost auto-post
For the current and previous month only, each live, active fixed cost valid in that month SHALL be posted once as an Expense on or after its post date (its day, capped at the month's last day). The entry SHALL get id `e-fix-<fixedId>-<YYYY-MM>`, the fixed cost's amount, category and name as note, the fixed-cost link and change time 0, with Type Expense even if its category was deleted. (TRK-06, FR-20, ADR-012, OP-M4-7, OP-M4-8; TC-M4-026…029, 033…036, 105; QA TC-M4-P12, P13, N10, N12)

#### Scenario: Posted on its day once (TC-M4-P12, TC-M4-029, TC-M4-105)
- **WHEN** rent of ₹12,000 is fixed on day 5 and the app runs the post twice on 2026-12-05
- **THEN** exactly one `e-fix-f-1-2026-12` exists, dated 2026-12-05 with note "House rent", and its row has the "Fixed" badge

#### Scenario: Day 31 in short months (TC-M4-P13, TC-M4-027)
- **WHEN** a fixed cost has day 31
- **THEN** it posts on 2026-04-30, 2027-02-28 and 2028-02-29

#### Scenario: Not before its day (TC-M4-N10, TC-M4-028)
- **WHEN** today is 2026-12-04 and the fixed day is 5
- **THEN** nothing is posted

#### Scenario: Paused or ended (TC-M4-N12, TC-M4-033)
- **WHEN** a fixed cost is inactive, deleted, ended in 2026-11, or starts in 2027-01, and today is 2026-12-13
- **THEN** nothing is posted for any of them

#### Scenario: Only current and previous month (TC-M4-034, TC-M4-035)
- **WHEN** a fixed cost started in 2026-06 and nothing is posted, and today is 2026-12-13
- **THEN** only 2026-11 and 2026-12 are posted; and on 2027-01-02 with day 5 only 2026-12 is posted

#### Scenario: Deleted category (TC-M4-036)
- **WHEN** the fixed cost's category was deleted
- **THEN** the entry is posted with Type Expense and the row shows "Uncategorised"

### Requirement: No duplicate fixed post
A fixed cost SHALL NOT be posted for a month when any record with its `e-fix-` id exists (live, edited or tombstone) or a live entry in that month already links to it. Posting SHALL never re-stamp an existing record and SHALL be idempotent. (FR-20, ADR-012, OP-M4-6, OP-M4-9; TC-M4-030, 031, 032, 106; QA TC-M4-N11)

#### Scenario: Deleted fixed entry not recreated (TC-M4-N11, TC-M4-030, TC-M4-106)
- **WHEN** the December rent entry is deleted (confirming "Delete this fixed entry for this month only? It will not be added again for this month."), the post runs again and the app is reloaded
- **THEN** it is not re-added for December 2026

#### Scenario: Edited or already linked (TC-M4-031, TC-M4-032)
- **WHEN** the posted record was edited to ₹11,000 on 2026-12-08, or another live December entry links to the same fixed cost
- **THEN** nothing new is posted

#### Scenario: January respects a December tombstone
- **WHEN** the December post was deleted and the post runs on 2027-01-02
- **THEN** nothing is posted

#### Scenario: Moved entry blocks the target month (LLD §7 step 4, OP-M4-9)
- **WHEN** a live entry linked to the fixed cost already sits in 2027-01
- **THEN** no `e-fix-f-1-2027-01` is posted

### Requirement: Fixed posts across devices
Auto-posts from several devices SHALL merge into one record per fixed cost and month. A user's delete or edit SHALL win over another device's later auto-post. Two calls running at the same time on one device SHALL post once. (TRK-06, FR-20, ADR-012, ADR-018; TC-M4-107, TC-M4-108, TC-M4-109)

#### Scenario: Two devices post offline (TC-M4-107)
- **WHEN** devices A and B both post f-1 for December and then sync
- **THEN** the merged 2026 file has one such entry

#### Scenario: Tombstone beats a stale post (TC-M4-108)
- **WHEN** device A deleted the December fixed entry, and stale device B posts it with change time 0
- **THEN** after merge the entry stays deleted, and B does not post it again

#### Scenario: Edit beats a stale post (TC-M4-109)
- **WHEN** device A edited December rent to ₹11,000 and device B posts ₹12,000 later
- **THEN** both show ₹11,000

#### Scenario: Concurrent post on one device
- **WHEN** two posts run at the same time on 2026-12-05
- **THEN** one record is added in total

### Requirement: When fixed costs are posted
The fixed-cost post SHALL run after the local data opens at boot, once after the first sync change, when the page becomes visible on a new local day, and when M6 saves or resumes a fixed cost. It SHALL return the count added, show no toast and never block rendering. Errors, missing meta or a closed database SHALL log and return 0. Its own inserts SHALL NOT re-trigger it. "Today" SHALL be the local date, never UTC. (FR-20, ADR-012, D-23; TC-M4-105, 112, 201; QA TC-M4-P12)

#### Scenario: Posted when returning on the 5th (TC-M4-P12, TC-M4-201)
- **WHEN** the app is open on 2026-12-04 with rent on day 5, and the page becomes visible again on 2026-12-05
- **THEN** the rent row appears with the "Fixed" badge

#### Scenario: Local midnight (plan Review Focus 1)
- **WHEN** the device time is 00:30 on 13 Dec in Asia/Kolkata
- **THEN** today is 2026-12-13

#### Scenario: M6 save posts at once (TC-M4-112)
- **WHEN** M6 saves a new fixed cost with a day on or before today in the current month
- **THEN** the post adds it and returns 1 (the S8 UI half is verified in M6)

### Requirement: Fixed, coming up
The "Fixed, coming up" card SHALL list the fixed costs valid in the shown month that have no record with their id and no live linked entry in the month. Each item SHALL show "auto-adds on <d Mon>" and its amount, sorted by day. **Manage** SHALL open `#settings/fixed`. (FIX-02, WF-03 step 1; TC-M4-037)

#### Scenario: Upcoming list skips deleted months (TC-M4-037)
- **WHEN** on 2026-12-13 f-1 is due on day 20 with nothing posted, and f-2's December entry is a tombstone
- **THEN** only f-1 is listed, with "auto-adds on 20 Dec"

#### Scenario: Manage
- **WHEN** the user taps Manage
- **THEN** the route becomes `#settings/fixed`

### Requirement: Offline use
Add, edit, delete and Mark settled SHALL work offline against local data. After the device reconnects and syncs, all of these changes SHALL be in the Drive year files. (ADR-002; TC-M4-206; QA TC-M4-P14)

#### Scenario: Work offline then sync (TC-M4-P14, TC-M4-206)
- **WHEN** offline, the user adds, edits, deletes and marks a loan settled, and then reconnects
- **THEN** the uploaded `paisaflow-entries-2026.json` contains all four changes

### Requirement: Safe rendering, access and translation
Notes, person names, category names and type names SHALL be rendered as text, never as HTML. Every visible label, toast, confirm text, and weekday and month name SHALL go through the dictionary. At 360 px there SHALL be no horizontal scroll, and day buttons SHALL be at least 44 px. All controls SHALL be reachable by keyboard with a visible focus, and toasts SHALL be announced. (ADR-019, ADR-020, NFR-02, NFR-03, LNG-02; TC-M4-202, TC-M4-203, TC-M4-204, TC-M4-205; QA TC-M4-N13)

#### Scenario: HTML in note shown as text (TC-M4-N13, TC-M4-204)
- **WHEN** an entry is added with note `<img src=x onerror=alert(1)>`
- **THEN** that literal text is shown and no script runs

#### Scenario: Manual checks (TC-M4-202, TC-M4-203, TC-M4-205)
- **WHEN** S6 is checked at 360 px, by keyboard and screen reader, and in Malayalam and German
- **THEN** there is no horizontal scroll, every control is reachable with visible focus, and labels, toasts, confirm texts, weekdays and months are translated
