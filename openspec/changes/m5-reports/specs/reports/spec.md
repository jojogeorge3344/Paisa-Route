# Spec Delta: reports

## Purpose

Lets a signed-in user preview a report for a chosen period, or of their loans, and download it as a PDF or Excel file built on the device.

## ADDED Requirements

### Requirement: Reports route
The route `#reports` SHALL render screen S7 inside the app shell, not the placeholder, with the report settings and a preview. All controls SHALL be reachable by keyboard, and at 360 px width the settings SHALL sit above the preview and tables SHALL scroll inside it. (REP-01, D-04; TC-M5-104, 206; QA TC-M5-P01)

#### Scenario: Reports opens (TC-M5-P01)
- **WHEN** an onboarded user opens `#reports`
- **THEN** S7 is shown with the heading "Reports" and no placeholder

### Requirement: Report type
S7 SHALL offer "Report type" in this order: "Monthly", "Week-wise", "Custom days", "Multi-month comparison", "Yearly", "Category", "Loans & dues". Changing the type SHALL keep the other settings. There SHALL be no user, member or everyone selector. (REP-01, REP-02 superseded by ADR-001, FRD §8.1; TC-M5-103; QA TC-M5-N05)

#### Scenario: No user selector (TC-M5-N05, TC-M5-103)
- **WHEN** S7 is shown
- **THEN** there is no user, member or everyone control, and the report header shows the profile name

### Requirement: Monthly and week periods
Monthly SHALL offer "Month" (default current) covering its first to last day. Week-wise SHALL offer "Any day in the week" (default today), cover Monday to Sunday of that week and show "<Monday date> – <Sunday date>". (FRD §8.1; TC-M5-001, 002; QA TC-M5-P01, P02, P03)

#### Scenario: Leap February (TC-M5-P02, TC-M5-001)
- **WHEN** Month is February 2028
- **THEN** the period is 1 Feb – 29 Feb 2028

#### Scenario: Week from a Sunday (TC-M5-P03, TC-M5-002)
- **WHEN** 13 December 2026 (Sunday) is picked
- **THEN** the period is 7 Dec (Mon) – 13 Dec 2026 (Sun)

### Requirement: Custom days period
Custom days and Category SHALL offer "From" and "To", defaulting to the first day two months ago and today. Both ends SHALL be included, and reversed dates SHALL be swapped without an error. (FRD §8.1; TC-M5-003; QA TC-M5-P04, N01)

#### Scenario: Inclusive range (TC-M5-P04)
- **WHEN** entries are dated 30 Nov, 1 Dec, 10 Dec and 11 Dec and the range is 1 Dec – 10 Dec
- **THEN** only the 1 Dec and 10 Dec entries are counted

#### Scenario: Reversed range (TC-M5-N01)
- **WHEN** From is 10 Dec 2026 and To is 1 Dec 2026
- **THEN** the range is 1 Dec – 10 Dec with no error

### Requirement: Multi-month and yearly periods
Multi-month SHALL offer "From month" and "To month" (default the last 3 months), cover whole months and swap reversed values. Yearly SHALL offer "Year" from 2000 to 2100, covering January to December; out-of-range values are clamped and an empty value means the current year. (FRD §8.1, OP-M5-2; TC-M5-004, 005; QA TC-M5-N02, N03)

#### Scenario: Reversed months (TC-M5-N02)
- **WHEN** From month is December 2026 and To month is October 2026
- **THEN** the report covers October to December 2026

#### Scenario: Year clamped (TC-M5-N03)
- **WHEN** the user enters 1999, then 2101
- **THEN** the year becomes 2000, then 2100

### Requirement: Cleared or malformed month and date fields
An empty or invalid value in "Month", "Any day in the week", "From", "To", "From month" or "To month" (including a year outside 2000–2100) SHALL NOT change the report: the last valid value, or the field default, stays in use and no error is raised. (FRD §8.1; TC-M5-104)

#### Scenario: Field cleared
- **WHEN** the user clears "Month", or one of the date fields, or types text that is not a month or date
- **THEN** the preview keeps showing the last valid period and nothing crashes

### Requirement: Category filter and category report
"Category" SHALL offer "All categories" plus expense categories and keep income for context; it SHALL be hidden and ignored for Multi-month and Loans & dues. The Category report SHALL require one category (default the first expense one) and be titled "Category report · <category name>". (FRD §8.1; TC-M5-010, 011, 103; QA TC-M5-P07, N05)

#### Scenario: Filter keeps income (TC-M5-P07)
- **WHEN** there is Food 800, Shopping 500, Salary 50,000 and Monthly is filtered to Food
- **THEN** spent is ₹800 and income is ₹50,000

#### Scenario: Hidden where not allowed (TC-M5-N05)
- **WHEN** Multi-month, then Loans & dues, is chosen
- **THEN** the "Category" select is hidden for both

#### Scenario: Category report type
- **WHEN** the type is Category and Food is chosen
- **THEN** the title is "Category report · Food" and expenses of other categories are left out

### Requirement: Include all transactions
S7 SHALL offer an "Include all transactions" checkbox, on by default and hidden for Loans & dues, which adds the Transactions table to the preview and the PDF. (REP-04, FRD §8.1; TC-M5-103; QA TC-M5-N05)

#### Scenario: Hidden for loans
- **WHEN** Loans & dues is chosen
- **THEN** the checkbox is not shown

### Requirement: Report figures
A report SHALL compute income, spent, fixed, needs, wants, saved, savings rate (0 when income is 0) and average spend per day over days up to today. Day-of-week totals and the top 5 one-off expenses SHALL exclude fixed expenses. Only live entries of the signed-in account are counted. (FRD §8.1; TC-M5-008, 009, 014, 018)

#### Scenario: No income
- **WHEN** income is 0 and spent is 4,000
- **THEN** the savings rate is 0% and saved is −4,000

#### Scenario: Future days
- **WHEN** December 2026 is viewed on 13 December with 26,000 spent
- **THEN** the average per day is 2,000

#### Scenario: Account switch
- **WHEN** a user signs out, another signs in on the same page and runs the same report
- **THEN** no figure of the first account is shown

### Requirement: Multi-month comparison
A report covering more than one month SHALL show a monthly statement with a Total row, rank months with spending from highest, show each month's top category, and list salary changes and extra income. (BRD acceptance, FRD §8.1; TC-M5-012, 013; QA TC-M5-P05)

#### Scenario: Ranking (TC-M5-P05)
- **WHEN** spending is Oct 30,000, Nov 42,000, Dec 35,000
- **THEN** Nov is #1, Dec #2, Oct #3, each month shows its top category, and the statement has a Total row

#### Scenario: Month without spending
- **WHEN** a month in the range has no expenses
- **THEN** it appears in the statement with rank "—"

### Requirement: Loans and dues report
Loans & dues SHALL cover all time (period "All time") and show "To receive", "To pay", "Net", "Lent in total", "Borrowed in total", a settled-versus-pending chart and the loan list. (REP-01, OP-M5-7; TC-M5-006, 015; QA TC-M5-P06)

#### Scenario: Totals (TC-M5-P06)
- **WHEN** receivables are 5,000 open and 3,000 settled, and payables 4,000 open and 1,000 settled
- **THEN** To receive is ₹5,000, To pay ₹4,000, Net ₹1,000, lent ₹8,000, borrowed ₹5,000, period "All time"

### Requirement: Loan status text
Each loan SHALL show "Settled on <d MMM yyyy>", "Pending · due <date>", "Overdue · due <date>" or "Pending", in the preview and the PDF. (WF-04, BRD acceptance; TC-M5-016)

#### Scenario: Settled loan
- **WHEN** a loan was settled on 10 November 2026
- **THEN** the preview and PDF show "Settled on 10 Nov 2026"

#### Scenario: Overdue loan
- **WHEN** an open loan was due on 10 Dec 2026 and today is 13 Dec 2026
- **THEN** it shows "Overdue · due 10 Dec 2026"

### Requirement: Preview
Before download, S7 SHALL show a preview with header, 6 KPI tiles (5 for Loans & dues), highlights, charts and tables, updating within 300 ms of a control change. Budget vs actual (chart and Budget / Used columns) SHALL appear only in Monthly with a saved plan. (REP-03, WF-05, OP-M5-10, NFR-01; TC-M5-017, 104, 201; QA TC-M5-P01)

#### Scenario: Monthly preview (TC-M5-P01, TC-M5-104)
- **WHEN** Monthly December 2026 has data and a saved plan
- **THEN** the header, 6 KPI tiles, charts, highlights and "Category breakdown" with "Budget" and "Used" are shown

#### Scenario: Charts by type (TC-M5-017)
- **WHEN** the type is Loans & dues, then Multi-month
- **THEN** Loans & dues shows only the loans chart, and Multi-month also shows the month ranking and stacked month charts

#### Scenario: No plan or other type
- **WHEN** there is no saved plan, or the type is not Monthly
- **THEN** there is no budget chart and no Budget or Used column

### Requirement: Empty report
A period with no entries SHALL show "No entries in this period." with no charts. Loans & dues with no loans SHALL show tiles at ₹0 and "No loans yet.". (FRD §8.1; TC-M5-109; QA TC-M5-N04, N06)

#### Scenario: Empty month (TC-M5-N06)
- **WHEN** the chosen month has no entries and the PDF is downloaded
- **THEN** the preview says "No entries in this period." and the PDF still has its header and page numbers

#### Scenario: No loans (TC-M5-N04)
- **WHEN** there are no loan entries and Loans & dues is chosen
- **THEN** the tiles show ₹0 and "No loans yet." is shown

### Requirement: Unknown category
An entry with a deleted or unknown category SHALL appear as "Uncategorised" in grey, in the preview, PDF and Excel. (FRD §11.2, CAT-05; TC-M5-109)

#### Scenario: Deleted category
- **WHEN** an entry's category was deleted
- **THEN** all three outputs name it "Uncategorised"

### Requirement: Older years
Years not on the device SHALL be downloaded on demand and reused afterwards. Local data SHALL be shown without waiting. If a year cannot be downloaded, the report uses local data with no error toast and shows "Some older entries are not on this device yet. Connect to the internet to include them.". (DP §6.4, OP-M5-6; TC-M5-101, 102; QA TC-M5-N11)

#### Scenario: Offline older year (TC-M5-N11)
- **WHEN** only 2026 is on the device, the device is offline and Multi-month Nov 2025 – Jan 2026 is chosen
- **THEN** the local data is previewed with the older-entries note and nothing crashes

#### Scenario: Download once (TC-M5-101)
- **WHEN** Yearly 2024 is opened twice while online
- **THEN** the 2024 file is downloaded only the first time

### Requirement: PDF download
The "PDF" button SHALL produce an A4 file with a blue header, title, "<sub> · <profileName> · generated <today>", KPI tiles, highlights, charts, tables with totals, and a footer "PaisaFlow report" and "Page i of n" on every page. Charts SHALL be complete, not half-drawn. (REP-04; TC-M5-023, 025, 105, 202; QA TC-M5-P08, P09)

#### Scenario: Download PDF (TC-M5-P08)
- **WHEN** Monthly December 2026 with data is downloaded and saved
- **THEN** "PaisaFlow Monthly report Dec 2026.pdf" is an A4 file with page numbers and the note reads "PDF saved."

#### Scenario: Tapped while animating (TC-M5-P09)
- **WHEN** PDF is tapped right after changing the report
- **THEN** every chart image in the file is complete

### Requirement: PDF language
The PDF SHALL be in English, or German when German is selected, while the screen follows the selected language. Characters outside Latin-1 other than € SHALL print as "?", and money in ₹ as "Rs. 1,20,000". (REP-07, OP-M5-4; TC-M5-022, 024, 204; QA TC-M5-P10)

#### Scenario: Malayalam (TC-M5-P10)
- **WHEN** the language is Malayalam and the PDF is downloaded
- **THEN** the screen is in Malayalam and the PDF text is English with no broken glyphs

#### Scenario: German
- **WHEN** the language is German
- **THEN** month names and every PDF label and footer text that has a German dictionary row are German ("Seite", "PaisaFlow-Bericht")
- **AND** text with no German row stays English until translated, including "All time" and the "of" in "Seite 1 of 3"

### Requirement: Excel download
The "Excel" button SHALL produce sheets Summary, Statement (only for more than one month), Categories, Entries, Loans; for Loans & dues only Summary and Loans. Each sheet has a bold frozen header on row 4, ₹ and % formats, and widths of 10–60 (46 where wrapped). (REP-05, BRD acceptance; TC-M5-026, 027, 029, 030, 203; QA TC-M5-P11)

#### Scenario: Multi-month workbook (TC-M5-P11)
- **WHEN** a Multi-month report is downloaded to Excel and saved
- **THEN** it has Summary, Statement, Categories, Entries, Loans with correct formats and dates, and the note reads "Excel file saved."

#### Scenario: Long note
- **WHEN** a note has 200 characters
- **THEN** its column is 46 wide with wrapped text and no text spills over

### Requirement: Excel content rules
Excel dates SHALL show the same calendar day in every time zone, as `dd mmm yyyy`. App text SHALL follow the selected language; user text is written unchanged and never as a formula. Loans list "Status" and a separate "Settled on" date. (REP-05, ADR-014, OP-M5-9; TC-M5-028)

#### Scenario: Time zones
- **WHEN** an entry dated 5 Dec 2026 is exported in Asia/Kolkata and in America/Los_Angeles
- **THEN** both files show 05 Dec 2026

#### Scenario: Settled loan in Excel
- **WHEN** a loan settled on 10 Nov 2026 is exported in English
- **THEN** "Status" is "Settled" and "Settled on" is 10 Nov 2026

### Requirement: File names
Files SHALL be named "PaisaFlow <report title> <period>.pdf" or ".xlsx", always in English, using only letters, digits, spaces and hyphens, at most 90 characters before the extension. (REP-06, FRD §8.2; TC-M5-019, 020, 021; QA TC-M5-P08, N10)

#### Scenario: Special characters (TC-M5-N10)
- **WHEN** a Category report for "Food & drinks" is downloaded
- **THEN** the name starts "PaisaFlow Category report Food drinks" with no &, · or double spaces and is at most 90 characters

#### Scenario: Date range
- **WHEN** Custom days 1 Dec – 7 Dec 2026 is downloaded as PDF
- **THEN** the name is "PaisaFlow Custom days report 1 Dec 2026 - 7 Dec 2026.pdf"

### Requirement: Saving and messages
Both buttons SHALL be disabled during an export. A save dialog is used where available, otherwise a browser download. The note under the buttons SHALL be announced politely and, when idle, read "Excel has separate sheets for summary, statement, categories, entries and loans.". (FRD §8.2, OP-M5-6; TC-M5-106, 107, 108, 205; QA TC-M5-N07, N08)

#### Scenario: Cancelled (TC-M5-N07)
- **WHEN** the user cancels the save dialog
- **THEN** the note reads "Download cancelled."

#### Scenario: Not allowed (TC-M5-N08)
- **WHEN** the browser blocks saving with NotAllowedError
- **THEN** the note reads "Could not save the file here (NotAllowedError)." and both buttons are enabled again

#### Scenario: No save dialog
- **WHEN** the browser has no save dialog and Excel is tapped
- **THEN** the file is downloaded by name and the note reads "Excel file saved."

### Requirement: Export failures
If an export library cannot load, the note SHALL read "PDF library did not load. Check your connection and reload." or "Excel library did not load. Check your connection and reload.". If building the file fails, it SHALL read "Could not save the file here (build)." and the buttons are enabled again. (FRD §8.2, OP-M5-6; TC-M5-107; QA TC-M5-N09)

#### Scenario: Library blocked (TC-M5-N09)
- **WHEN** the libraries are blocked and the user taps PDF, then Excel
- **THEN** the matching library message is shown each time

#### Scenario: Build error
- **WHEN** building the file throws
- **THEN** the note reads "Could not save the file here (build)."
