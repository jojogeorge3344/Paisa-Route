# PaisaFlow — Functional Requirements Document (FRD)

*Full workflow · screens · fields · rules · data · permissions*

| Document | Version | Date | Status | Based on | Reference build |
|---|---|---|---|---|---|
| PaisaFlow FRD | 1.0 | 13 December 2026 | Draft for development | PaisaFlow BRD v1.0 | PaisaFlow-mockup.html, PaisaFlow-login.zip |

> Flow diagrams are written in Mermaid and render on GitHub, GitLab, Notion, Obsidian and VS Code (with the Mermaid preview).
> Shapes: stadium = start/end · diamond = decision · rectangle = user step · parallelogram = system action.

## Contents

- [1. Introduction](#1-introduction)
  - [1.1 Purpose](#11-purpose)
  - [1.2 Conventions](#12-conventions)
  - [1.3 System overview](#13-system-overview)
  - [1.4 Screen inventory](#14-screen-inventory)
- [2. End-to-end workflows](#2-end-to-end-workflows)
  - [2.1 WF-01 First login (new user)](#21-wf-01-first-login-new-user)
  - [2.2 WF-02 Returning login](#22-wf-02-returning-login)
  - [2.3 WF-03 Monthly money cycle](#23-wf-03-monthly-money-cycle)
  - [2.4 WF-04 Loan / due lifecycle](#24-wf-04-loan--due-lifecycle)
  - [2.5 WF-05 Report and export](#25-wf-05-report-and-export)
  - [2.6 WF-06 Settings changes](#26-wf-06-settings-changes)
  - [2.7 WF-07 Sign out](#27-wf-07-sign-out)
- [3. Roles and permissions](#3-roles-and-permissions)
- [4. Authentication and onboarding screens](#4-authentication-and-onboarding-screens)
  - [4.1 S1 Login](#41-s1-login)
  - [4.2 S2 Your details](#42-s2-your-details)
  - [4.3 S3 Monthly income](#43-s3-monthly-income)
- [5. S4 Dashboard](#5-s4-dashboard)
- [6. S5 Budget Planner](#6-s5-budget-planner)
  - [6.1 Calculation logic](#61-calculation-logic)
  - [6.2 Fields and actions](#62-fields-and-actions)
- [7. S6 Financial Tracker](#7-s6-financial-tracker)
  - [7.1 Layout and behaviour](#71-layout-and-behaviour)
  - [7.2 Add / edit entry form](#72-add--edit-entry-form)
  - [7.3 Fixed expense auto-posting](#73-fixed-expense-auto-posting)
- [8. S7 Reports](#8-s7-reports)
  - [8.1 Report types and controls](#81-report-types-and-controls)
  - [8.2 Export rules](#82-export-rules)
- [9. S8–S13 Settings](#9-s8s13-settings)
  - [9.1 S8 Fixed monthly](#91-s8-fixed-monthly)
  - [9.2 S9 Categories (Admin)](#92-s9-categories-admin)
  - [9.3 S10 Types (Admin)](#93-s10-types-admin)
  - [9.4 S11 Users & roles (Admin)](#94-s11-users--roles-admin)
  - [9.5 S12 Preferences](#95-s12-preferences)
  - [9.6 S13 Language](#96-s13-language)
- [10. Data model and security](#10-data-model-and-security)
  - [10.1 Tables](#101-tables)
  - [10.2 Row-level security](#102-row-level-security)
  - [10.3 Sync and errors](#103-sync-and-errors)
- [11. Non-functional requirements](#11-non-functional-requirements)
  - [11.1 Traceability to BRD](#111-traceability-to-brd)
  - [11.2 Open points](#112-open-points)

---

# 1. Introduction

## 1.1 Purpose

This Functional Requirements Document (FRD) describes **how PaisaFlow works**, end to end: every workflow, screen, field, validation, calculation, message, data rule and permission. It turns the business requirements in **PaisaFlow BRD v1.0** into a specification that developers and testers can build and verify against. The clickable reference is **PaisaFlow-mockup.html**.

## 1.2 Conventions

- **FR-xx** IDs are functional requirements. BRD IDs (AUTH, ONB, DSH, BUD, TRK, REP, FIX, CAT, TYP, USR, PRF, LNG) are cross-referenced in section 10.
- “User” = any signed-in person. “Admin” and “Member” are roles (section 3).
- Amounts are whole rupees (₹), stored as integers. Months are YYYY-MM; dates are YYYY-MM-DD in the user's local time zone.
- Messages in quotes are the exact UI text in English; every message is also translated into the 5 other languages.

## 1.3 System overview

PaisaFlow is a single-page web application. The browser renders all screens and runs all calculations. Authentication is Google OAuth through Supabase Auth. Data lives in a hosted Postgres database protected by row-level security (RLS). Charts use Chart.js; PDF export uses jsPDF + AutoTable; Excel export uses ExcelJS.

```mermaid
flowchart LR
  n0(["User's browser (PaisaFlow web app)"])
  n1[/"Supabase Auth → Google account chooser"/]
  n2[/"Session token returned to app"/]
  n3[/"Postgres with RLS (profiles, entries, budgets…)"/]
  n0 --> n1 --> n2 --> n3
```

## 1.4 Screen inventory

| ID | Screen | Route / file | Access |
|---|---|---|---|
| S1 | Login | login.html | Public |
| S2 | Your details (onboarding step 2) | welcome.html | Signed in, not onboarded |
| S3 | Monthly income (onboarding step 3) | welcome.html (step 3) | Signed in, no income yet |
| S4 | Dashboard | app #dashboard | All roles |
| S5 | Budget Planner | app #budget | All roles |
| S6 | Financial Tracker | app #tracker | All roles |
| S7 | Reports | app #reports | All roles |
| S8 | Settings › Fixed monthly | app #settings/fixed | All roles (own data) |
| S9 | Settings › Categories | app #settings/categories | Admin edits; Member views |
| S10 | Settings › Types | app #settings/types | Admin edits; Member views |
| S11 | Settings › Users & roles | app #settings/users | Admin |
| S12 | Settings › Preferences | app #settings/prefs | All roles |
| S13 | Settings › Language | app #settings/lang | All roles |

---

# 2. End-to-end workflows

This section shows the complete journey through the product. Each workflow has a diagram and a numbered step table.

## 2.1 WF-01 First login (new user)

```mermaid
flowchart TD
  n0(["Open PaisaFlow"])
  n1["Login page: tap Sign in with Google"]
  n2[/"Google account chooser (+ password if Google asks)"/]
  n3[/"Profile row created, first user = Admin"/]
  n4{"Onboarded?"}
  n5["Step 2: name, job, mobile"]
  n6["Step 3: monthly income"]
  n7(["Budget Planner with plan ready"])
  n0 --> n1 --> n2 --> n3 --> n4 --> n5 --> n6 --> n7
```

| # | Actor | Action / system behaviour |
|---|---|---|
| 1 | User | Opens the app URL. No session → Login page (S1). |
| 2 | User | Taps “Sign in with Google”. App calls Supabase signInWithOAuth(provider=google, prompt=select_account). |
| 3 | Google | Shows the device's Google accounts. User picks one; Google asks for the password/2-step check if needed. PaisaFlow never sees it. |
| 4 | System | Returns to the app with a session. Database trigger creates a profiles row (id, email, full_name, avatar). If it is the first profile ever, role = admin, else member. |
| 5 | System | Auth guard reads the profile. onboarded_at is empty → redirect to S2. |
| 6 | User | Fills full name, job, mobile → “Continue”. Profile is updated (job, phone_cc, phone). Step flag “needs income” is set. |
| 7 | User | Enters monthly income (or taps a quick-pick chip) → “Show my budget plan”. |
| 8 | System | Saves income to profile, sets onboarded_at = now(), creates this month's budget (salary = income, split % = category defaults), opens Budget Planner (S5) with the “Your budget plan is ready” card and the toast “Welcome to PaisaFlow, <first name>!”. |

## 2.2 WF-02 Returning login

```mermaid
flowchart TD
  n0(["Open PaisaFlow"])
  n1{"Valid session?"}
  n2["If no: Sign in with Google"]
  n3[/"Load profile + data"/]
  n4{"Onboarding complete?"}
  n5(["Dashboard (S4)"])
  n0 --> n1 --> n2 --> n3 --> n4 --> n5
```

| # | Actor | Action / system behaviour |
|---|---|---|
| 1 | System | If a session exists, skip the Login page. Otherwise show S1 and run Google sign-in. |
| 2 | System | Load profile, shared config (categories, types) and the user's data. Show “Restoring your data…” while loading. |
| 3 | System | If step 2 is not done → S2. If step 2 done but income missing → S3 (resume). Otherwise open the Dashboard. |
| 4 | System | Language and theme from the profile are applied before the first screen is shown. |

## 2.3 WF-03 Monthly money cycle

```mermaid
flowchart TD
  n0(["Month starts"])
  n1[/"Fixed costs auto-added on their day"/]
  n2["Check / adjust salary + split in Budget Planner"]
  n3["Add daily entries in Tracker"]
  n4{"Over a category limit?"}
  n5["Watch Dashboard KPIs + insights"]
  n6["Download monthly report"]
  n7(["Month closed (data kept)"])
  n0 --> n1 --> n2 --> n3 --> n4 --> n5 --> n6 --> n7
```

| # | Actor | Action / system behaviour |
|---|---|---|
| 1 | System | On first load in a month (and on each day), every active fixed expense whose day has arrived and that has no entry yet for this month is added to the Tracker as an Expense with fixed_id set. |
| 2 | User | Opens Budget Planner. Salary is pre-filled (rule in 6.1). User adjusts amount or category % and taps “Save plan”. |
| 3 | User | Adds income, expenses, savings and loans in the Financial Tracker as they happen. |
| 4 | System | Budget cards and Dashboard “Budget used by category” update immediately; a category over its limit turns red with “₹X over”. |
| 5 | User | Uses Dashboard filters to review; downloads the monthly PDF or Excel report from Reports. |

## 2.4 WF-04 Loan / due lifecycle

```mermaid
flowchart TD
  n0(["Add entry with Type To receive / To pay"])
  n1[/"Status = Pending"/]
  n2{"Due date passed?"}
  n3[/"Shown as Overdue (red)"/]
  n4["User taps Mark settled"]
  n5(["Status = Settled, settled_on = today"])
  n0 --> n1 --> n2 --> n3 --> n4 --> n5
```

| State | Condition | Shown as | Counts in |
|---|---|---|---|
| Pending | status = pending and (no due date or due ≥ today) | “due <date>” | To receive / To pay totals |
| Overdue | status = pending and due < today | “overdue <date>” in red | To receive / To pay totals |
| Settled | status = settled | “Settled on <date>” | Lent / borrowed history only |

On “Mark settled” the toast is “Marked as received today” (To receive) or “Marked as paid today” (To pay). Settling is allowed only for the entry owner.

## 2.5 WF-05 Report and export

```mermaid
flowchart TD
  n0(["Open Reports"])
  n1["Pick report type + period (+ user for Admin)"]
  n2[/"Build data set + charts"/]
  n3["Preview on screen"]
  n4{"PDF or Excel?"}
  n5[/"Generate file in browser"/]
  n6(["File downloaded"])
  n0 --> n1 --> n2 --> n3 --> n4 --> n5 --> n6
```

## 2.6 WF-06 Settings changes

| # | Actor | Action / system behaviour |
|---|---|---|
| 1 | Admin | Adds/edits/deletes a Category or Type → saved to shared config; all users see the change on next data refresh (real-time where supported). |
| 2 | User | Adds/edits a Fixed expense → Budget Planner recalculates for every month in its range; future auto-added entries use the new amount; past entries are not changed. |
| 3 | User | Changes language or theme → whole app re-renders instantly; saved to profile for all devices. |
| 4 | Admin | Changes a user's role → takes effect on that user's next data load. |

## 2.7 WF-07 Sign out

Sidebar › “Sign out” ends the Supabase session, clears in-memory data, and returns to the Login page. Language and theme stay on the device for the login page.

---

# 3. Roles and permissions

| Function | Admin | Member |
|---|---|---|
| Sign in with Google, onboarding | Yes | Yes |
| View own Dashboard, Budget, Tracker, Reports | Yes | Yes |
| View another user's data (user filter) | Yes (read-only) | No |
| “Everyone” combined view in Dashboard / Reports | Yes | No |
| Add / edit / delete own entries, fixed costs, budget | Yes | Yes |
| Edit another user's entries | No | No |
| Add / edit / delete Categories and Types | Yes | No (view only) |
| Users & roles page; change roles | Yes | No |
| Edit own profile, language, theme | Yes | Yes |
| Load sample data / delete own data | Yes | Yes |

**FR-01** Permissions must be enforced in the database (RLS), not only hidden in the UI. **FR-02** The last remaining Admin cannot be changed to Member.

---

# 4. Authentication and onboarding screens

## 4.1 S1 Login

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Theme button | Icon button | — | Device setting | Toggles light/dark; remembered on device. |
| Language button | Icon + menu | — | Device / English | 6 options; closes on outside tap or Esc; whole page re-translates. |
| Sign in with Google | Primary button | — | — | Starts Google OAuth with prompt=select_account. |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Sign in | Anyone | Redirect to Google; on return create/load profile; route per WF-02. | Error from Google is shown inline, e.g. “Sign-in was cancelled.” |
| Open with session | Anyone | Skip login; route per WF-02. | — |

## 4.2 S2 Your details

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Full name | Text | Yes | Google name | Trimmed, spaces collapsed, ≥ 2 characters → “Enter your full name”. |
| What do you do? | Select | Yes | Empty | Salaried employee, Government employee, Business owner, Self-employed / freelancer, Student, Homemaker, Retired, Other → “Tell us what you do”. |
| Your job | Text | If Other | Empty | Shown only when job = Other; required then. |
| Country code | Select | Yes | +91 India | +91, +971, +966, +974, +965, +968, +1, +44, +49, +61. |
| Mobile number | Tel | Yes | Empty | Spaces/dashes removed. +91: /^[6-9]\d{9}$/ → “Enter a valid 10-digit mobile number”. Others: 6–14 digits → “Enter a valid mobile number”. |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Continue | User | Validate; on error keep all typed values and show the first error. On success save name, job, phone_cc, phone; go to S3. | Error banner (above) |
| Sign out | User | End session → S1. | — |
| Edit details (from Preferences) | User | Same form, title “Edit your details”, button “Save details”, plus Cancel. Does not show S3. | “Details saved” |

## 4.3 S3 Monthly income

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Monthly salary / income | Number | Yes | Empty | Integer > 0 → “Enter your monthly income”. |
| Quick-pick chips | Buttons | — | — | ₹20,000 / 35,000 / 50,000 / 75,000 / 1,00,000 fill the field. |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Show my budget plan | User | Save income; set onboarded_at; create budget for current month (salary, default %); open S5 with ready card. | “Welcome to PaisaFlow, <first name>!” |
| Add rent / EMI (ready card) | User | Open S8 Fixed monthly; card dismissed. | — |
| Got it (ready card) | User | Dismiss card for this session. | — |

---

# 5. S4 Dashboard

Read-only. **FR-10** The Dashboard must not contain any control that creates, edits or deletes data (except “Load sample data” on the empty state).

### Filters

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| View by | Segmented | Yes | Month | Month / Date range / Year. |
| Month | Month picker | If Month | Current month | — |
| From / To | Date pickers | If Range | 1st of month / today | If From > To they are swapped. |
| Year | Select | If Year | Current year | Years that have data + current. |
| Category | Multi-select chips | No | All categories | Empty = all. |
| Type | Select | No | All | All or one Type. |
| User (Admin only) | Select | No | Me | Me / each member / Everyone. |

### Widgets and their data

| Widget | Content and formula |
|---|---|
| KPI: Income | Σ amount where behaviour = income in period. |
| KPI: Spent | Σ amount where behaviour = expense in period (includes auto-added fixed costs). |
| KPI: Saved | Income − Spent; savings rate = Saved ÷ Income × 100 (0 if no income). |
| KPI: To receive / To pay | Σ pending receivables / payables (all time, not period-bound), with counts and next due date. |
| Spending by category | Doughnut of expense totals per category; legend with ₹ and %. |
| Income vs spending | Bars per day (Month/Range) or per month (Year), with savings line. |
| Budget used by category | Per category: spent ÷ plan limit (6.1); red when > 100%. |
| Fixed, coming up | Fixed expenses not yet added this month: name, day, amount; “Manage” → S8. |
| Who owes you / Whom you owe | Pending loans sorted by due date; overdue in red. |
| Smart insights | Up to 4 cards, e.g. top category and its share, fixed costs as % of salary, categories over budget, change vs last month. |
| Empty state | “Your account has no data yet” with “Load sample data”. |

---

# 6. S5 Budget Planner

## 6.1 Calculation logic

| Value | Formula / rule |
|---|---|
| Salary (month m) | If a saved plan exists for m → plan.salary. Else Σ income entries with category Salary in m. Else the latest earlier saved plan's salary. Else profile income. Else 0. |
| Fixed list | Fixed expenses where active and from ≤ m and (until empty or until ≥ m). |
| Fixed total | Σ fixed.amount. |
| Flexible money | max(0, Salary − Fixed total). |
| Weights w[c] | Saved plan % for category c, else category default %. Only expense and saving categories with % > 0. |
| Limit[c] | round(Flexible × w[c] ÷ 100). |
| Needs / Wants / Savings | Σ Limit[c] by group (need / want / save). |
| Max you can spend | Σ Limit[c] for expense categories; per day = ÷ days in month. |
| % of salary | value ÷ Salary × 100, 0 when Salary = 0 (no division error). |
| Split check | Σ w = 100 → “Flexible split adds up to 100%”; else warning with the actual total. |
| Spent[c] | Σ expense entries of category c in m; over when Spent > Limit → “₹X over · spent ₹Y”. |

**Worked example:** Salary ₹50,000, fixed ₹15,000 → Flexible ₹35,000. Food 18% → ₹6,300 (₹203/day in a 31-day month). Savings 40% → ₹14,000.

## 6.2 Fields and actions

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Month | Month picker | Yes | Current month | Changing month discards unsaved edits. |
| Monthly salary / income | Number (large) | Yes | Per 6.1 | ≥ 0; recalculates 450 ms after typing stops; cursor kept. |
| Category % | Number per card | No | Per 6.1 | 0–100; recalculates live. |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Save plan | User | Upsert budget (user, month, salary, w). Badge “Saved plan”. | “Budget plan saved for <Month YYYY>” |
| Reset to ₹0 | User | Save budget with salary 0 and default %. | “Budget reset to ₹0 — enter your salary” |
| Manage fixed expenses | User | Open S8. | — |

---

# 7. S6 Financial Tracker

## 7.1 Layout and behaviour

- Calendar date picker. Selecting any date loads **all entries of that month**, grouped by day (newest first), and highlights the selected day.
- Month totals strip: Income, Spent, To receive, To pay.
- Each row: category icon, category name, note, person (loans), Type pill, amount (green income / red expense), fixed badge, Edit, Delete; loans show status and “Mark settled”.
- Admin can pick another user to view their tracker read-only (form hidden).

## 7.2 Add / edit entry form

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Type | Select | Yes | Expense | From Types list. Changing Type filters categories to the same behaviour. |
| Date | Date | Yes | Selected day | Any date. |
| Category | Select | Yes | First matching | → “Pick a category”. |
| Who owes you / Whom you owe | Text | Loans | Empty | Shown for To receive / To pay only. |
| Due date | Date | No | Empty | Loans only. |
| Note | Text | No | Empty | Max 120 characters. |
| Amount (₹) | Number | Yes | Empty | Integer > 0 → “Enter an amount”. |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Add entry | Owner | Insert entry (kind copied from Type behaviour; loans status = pending). | “Entry added” |
| Edit | Owner | Load row into form (title “Edit entry”, button “Save changes”); update on save. | “Entry updated” |
| Delete | Owner | Confirm, then delete. | “Entry deleted” |
| Mark settled | Owner | status = settled, settled_on = today. | “Marked as received/paid today” |

## 7.3 Fixed expense auto-posting

**FR-20** For each active fixed expense valid in the month, when today ≥ its day (day 31 → last day of shorter months) and no entry with that fixed_id exists for the month, insert an Expense entry (date = that day, amount, category, note = name, fixed_id). Editing or deleting an auto-posted entry does not recreate it in the same month.

---

# 8. S7 Reports

## 8.1 Report types and controls

| Type | Controls | Period rule | Sections and charts |
|---|---|---|---|
| Monthly | Month | 1st–last day | KPIs, highlights, category doughnut, daily spend + running total, budget vs actual, entries. |
| Week-wise | Week | Mon–Sun | KPIs, day-of-week bars, categories, entries. |
| Custom days | From, To | Inclusive; swapped if reversed | As Monthly. |
| Multi-month | From month, To month | Whole months | Ranking by spend (chart), monthly statement table with totals, top category per month and overall, income/spent/saved trend, stacked categories, salary changes, extra income, loans with “Settled on”. |
| Yearly | Year | Jan–Dec | Month trend, categories, savings rate. |
| Category | Period + category | As chosen | Category trend and entries (income kept for context). |
| Loans & dues | — | All time | To receive, To pay, Net, lent / borrowed totals, settled vs pending chart, list. |

Common controls: Category filter (not for Multi-month / Loans), User (Admin: me / member / everyone).

## 8.2 Export rules

| Format | Rules |
|---|---|
| PDF (A4) | Branded header, report title and period, KPI tiles, highlights, charts as images captured after animation stops, tables with totals, page numbers. Text in English (German if German selected) because standard PDF fonts cannot show Indic scripts. |
| Excel (.xlsx) | Sheets: Summary, Statement (multi-month), Categories, Entries, Loans. Header row bold and frozen; ₹ number format; % format; dates written as UTC to avoid time-zone shift; column widths sized to content; wrap text where long; no overlapping cells. |
| File name | “PaisaFlow <report title> <period>.pdf/.xlsx”, only letters, digits, spaces, hyphens; max 90 characters. |
| Messages | “PDF saved.” / “Excel file saved.” / “Download cancelled.” / “Could not save the file here (<code>).” |

---

# 9. S8–S13 Settings

Settings is a collapsible sidebar group. Opening any sub-page expands the group and highlights the item.

## 9.1 S8 Fixed monthly

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Name | Text | Yes | — | e.g. House rent, Car EMI. |
| Category | Select | Yes | Rent | Expense categories. |
| Amount / month | Number | Yes | — | > 0. |
| Day of month | Number | Yes | 1 | 1–31. |
| Starts | Month | Yes | Current month | — |
| Ends (optional) | Month | No | Empty | ≥ Starts → “End month is before the start month”. |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Add / Save | Owner | Insert / update. Future months use the new amount. | “Fixed expense added” / “Fixed expense saved — future months use the new amount” |
| Pause / Resume | Owner | active = false/true. | — |
| Delete | Owner | Confirm; delete definition (posted entries kept). | “Fixed expense deleted” |

Missing name, amount or start → “Fill in name, amount and start month”.

## 9.2 S9 Categories (Admin)

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Name | Text | Yes | — | Unique (case-insensitive) → “That category already exists”. |
| Type | Select | Yes | Expense | Decides behaviour. |
| Group | Select | Expense/Saving | Need | Need / Want / Save. |
| Split % | Number | No | 0 | 0–100. Header shows “Split total X%”. |
| Colour | Colour | Yes | Palette | — |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Add / Save / Delete | Admin | Update shared config. Delete asks for confirmation; entries keep the category id and show it as “Uncategorised” if missing. | “Category added / saved / deleted” |

## 9.3 S10 Types (Admin)

| Field | Control | Req. | Default | Validation / rules |
|---|---|---|---|---|
| Type name | Text | Yes | — | Unique → “That type already exists”. |
| Works as | Select | Yes | Expense | Expense — money out · Income — money in · To receive — money you lent · To pay — money you borrowed · Saving — money set aside. |
| Colour | Colour | Yes | Palette | — |

| Action | Who | System behaviour | Message |
|---|---|---|---|
| Add / Save / Delete | Admin | Update shared config. Cannot delete the last type → “Keep at least one type”. | “Type added — pick it when you add a category” / “Type saved” / “Type deleted” |

## 9.4 S11 Users & roles (Admin)

Table: Name, Email, Job, Mobile, Role (select), Member since. Changing Role saves immediately → “Role updated”. FR-02 applies.

## 9.5 S12 Preferences

- Profile card: Google photo, name, email, job, mobile; “Edit details” opens the S2 form in edit mode.
- Theme (light / dark) and currency symbol (default ₹).
- “Load sample data” → “Sample data loaded into your account”. “Delete my data” (confirm) → “Your data was deleted”.

## 9.6 S13 Language

Options: Malayalam, English, Hindi, Kannada, Tamil, German. Selecting one re-renders the whole app at once (menus, labels, placeholders, messages, chart labels, month and weekday names via Intl), saves to the profile, and shows “Language changed”. Brand name, email addresses and phone codes are never translated.

---

# 10. Data model and security

## 10.1 Tables

| Table | Columns (type) | Notes |
|---|---|---|
| profiles | id uuid PK = auth user · email text · full_name text · avatar_url text · role text (admin\|member) · job text · phone_cc text default +91 · phone text · monthly_income int · language text · theme text · currency text · onboarded_at timestamptz · created_at timestamptz | Created by trigger on sign-up. Role change guarded by trigger. |
| entries | id uuid PK · user_id uuid FK · date date · type_id text · category_id text · kind text · amount int · note text · person text · due date · status text (pending\|settled) · settled_on date · fixed_id uuid · created_at | Index (user_id, date). |
| budgets | user_id uuid · month char(7) · salary int · weights jsonb · PK (user_id, month) | One plan per user per month. |
| fixed_expenses | id uuid PK · user_id · name · category_id · amount int · day smallint · from_month · until_month · active bool | — |
| categories | id text PK · name · type_id · grp (need\|want\|save) · pct smallint · color | Shared config. |
| types | id text PK · name · kind (expense\|income\|receivable\|payable\|saving) · color | Shared config. |

## 10.2 Row-level security

| Table | Select | Insert / Update / Delete |
|---|---|---|
| profiles | own row; Admin all | own row (not role); Admin may update role |
| entries, budgets, fixed_expenses | user_id = auth.uid(); Admin all | user_id = auth.uid() only |
| categories, types | any signed-in user | Admin only |

## 10.3 Sync and errors

- Writes are debounced and sent one at a time; identical data is not re-sent.
- Sidebar status: “Saved to your account”; on failure “Couldn't save — will retry” and retry with back-off; data kept in memory until saved.
- Real-time subscription refreshes another device's view within a few seconds.

---

# 11. Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-01 | Performance | First screen ≤ 3 s on 4G; filter/chart updates ≤ 300 ms for 12 months of data; PDF ≤ 5 s. |
| NFR-02 | Responsive | 360 px to 1920 px; sidebar becomes a drawer < 900 px; touch targets ≥ 44 px; form inputs 16 px to stop iOS zoom. |
| NFR-03 | Accessibility | Labels on all inputs, keyboard navigation, focus rings, aria-live for errors and toasts, WCAG AA contrast in both themes. |
| NFR-04 | Security | HTTPS only; no passwords stored; RLS on every table; anon key only in the browser; service key never shipped. |
| NFR-05 | Privacy | Mobile and job visible only to the user and Admins. |
| NFR-06 | Browsers | Latest Chrome, Edge, Safari, Firefox; Android Chrome; iOS Safari. |
| NFR-07 | Animation | Page and card transitions ≤ 300 ms; respect prefers-reduced-motion. |

## 11.1 Traceability to BRD

| BRD module | BRD IDs | FRD sections |
|---|---|---|
| M1 Authentication & Onboarding | AUTH-01…07, ONB-01…10 | 2.1, 2.2, 2.7, 4 |
| M2 Dashboard | DSH-01…09 | 5 |
| M3 Budget Planner | BUD-01…10 | 6 |
| M4 Financial Tracker | TRK-01…09 | 2.3, 2.4, 7 |
| M5 Reports | REP-01…07 | 2.5, 8 |
| M6 Settings | FIX, CAT, TYP, USR, PRF, LNG | 2.6, 9 |
| M7 Shared platform | — | 3, 10, 11 |

## 11.2 Open points

- Confirm performance targets and supported browsers.
- Confirm behaviour when a category in use is deleted (current spec: keep entries, show “Uncategorised”).
- Confirm whether Members may see the Users & roles page at all (current spec: no).
