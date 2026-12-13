# PaisaFlow — Business Requirements Document (BRD)

*Expense, budget and finance tracker · module-wise requirements*

| Document | Version | Date | Status | Reference build |
|---|---|---|---|---|
| PaisaFlow BRD | 1.0 | 13 December 2026 | Draft for development | PaisaFlow-mockup.html, PaisaFlow-login.zip |

## Contents

- [1. Introduction](#1-introduction)
  - [1.1 Purpose](#11-purpose)
  - [1.2 Business objectives](#12-business-objectives)
  - [1.3 Scope](#13-scope)
  - [1.4 Users and roles](#14-users-and-roles)
  - [1.5 Module map](#15-module-map)
- [2. M1 — Authentication & Onboarding](#2-m1--authentication--onboarding)
  - [2.1 Login](#21-login)
  - [2.2 First-login onboarding (3 steps)](#22-first-login-onboarding-3-steps)
- [3. M2 — Dashboard](#3-m2--dashboard)
- [4. M3 — Budget Planner](#4-m3--budget-planner)
  - [4.1 Calculation rules](#41-calculation-rules)
- [5. M4 — Financial Tracker](#5-m4--financial-tracker)
- [6. M5 — Reports](#6-m5--reports)
- [7. M6 — Settings](#7-m6--settings)
  - [7.1 Fixed monthly](#71-fixed-monthly)
  - [7.2 Categories](#72-categories)
  - [7.3 Types](#73-types)
  - [7.4 Users & roles](#74-users--roles)
  - [7.5 Preferences](#75-preferences)
  - [7.6 Language](#76-language)
- [8. M7 — Shared platform requirements](#8-m7--shared-platform-requirements)
  - [8.1 Data entities](#81-data-entities)
  - [8.2 Recommended technology](#82-recommended-technology)
  - [8.3 Assumptions and constraints](#83-assumptions-and-constraints)

---

# 1. Introduction

## 1.1 Purpose

This document sets out the business requirements for **PaisaFlow**, a web application that helps individuals and small groups (a family, a household, a small team) record daily spending, plan a monthly salary budget, keep track of money lent and borrowed, and download clear reports. It is organised module by module so that each module can be designed, built and tested on its own.

## 1.2 Business objectives

- Give every user one clear view of where their money goes each month.
- Turn a monthly salary into a practical plan: fixed costs first, then needs, wants and savings.
- Make loans and dues (to receive / to pay) visible until they are settled.
- Produce shareable PDF and Excel reports without manual work.
- Keep each person's data private, while letting an admin see everyone's data.
- Work on any device, in six languages, with data restored after signing in with Google.

## 1.3 Scope

| In scope | Out of scope (this release) |
|---|---|
| Google sign-in, first-login onboarding | Bank / UPI / SMS auto-import of transactions |
| Dashboard, Budget Planner, Financial Tracker, Reports, Settings | Bill payments or money transfers |
| Role-based access (Admin, Member) | Native Android / iOS apps (web app is responsive) |
| PDF and Excel export | Multi-currency conversion |
| 6 languages, light and dark theme | Email / push reminders |
| Central hosted database with row-level security | Offline-first sync |

## 1.4 Users and roles

| Role | Who | Can see | Can change |
|---|---|---|---|
| Admin | Owner of the workspace. The first person to sign in becomes Admin. | Own data and every member's data (read-only for others' entries). | Own data; shared Categories and Types; users' roles. |
| Member | Any other person who signs in with Google. | Only their own data. | Only their own entries, budget, fixed costs and preferences. |

## 1.5 Module map

| # | Module | Summary |
|---|---|---|
| M1 | Authentication & Onboarding | Google sign-in, first-login details and monthly income. |
| M2 | Dashboard | View-only summary with filters, KPIs, charts and insights. |
| M3 | Budget Planner | Salary split: fixed costs off first, the rest by %. |
| M4 | Financial Tracker | Calendar and month list; add, edit, delete entries; loans and dues. |
| M5 | Reports | 7 report types with charts; PDF and Excel download. |
| M6 | Settings | Fixed monthly, Categories, Types, Users & roles, Preferences, Language. |
| M7 | Shared platform | Language, theme, layout, sync, security (applies to all modules). |

**Menu order (sidebar):** Dashboard → Budget Planner → Financial Tracker → Reports → Settings (expandable group with its sub-modules). The sidebar can be collapsed to icons on desktop and opens as a drawer on mobile.

**Priority key:** **Must** – required for launch. **Should** – important, can follow shortly after launch. **Could** – nice to have.

---

# 2. M1 — Authentication & Onboarding

**Purpose:** let people sign in only with their Google account, and collect the minimum details needed to set up their account and first budget.

## 2.1 Login

| ID | Requirement | Priority |
|---|---|---|
| AUTH-01 | Login page shows the PaisaFlow brand, a short value statement and a single **Sign in with Google** button. No email or password fields. | Must |
| AUTH-02 | Sign-in uses Google's own account chooser (lists all Google accounts on the device). Google itself asks for the password when needed; PaisaFlow never asks for or stores a password. | Must |
| AUTH-03 | Login page has two icon buttons: dark/light mode, and language (6 languages). The choice applies immediately to the whole page. | Must |
| AUTH-04 | If a valid session already exists, the user goes straight into the app without seeing the login page. | Must |
| AUTH-05 | Session stays signed in on the device until the user signs out. Sign out returns to the login page. | Must |
| AUTH-06 | The first account ever to sign in becomes **Admin**; everyone after becomes **Member**. | Must |
| AUTH-07 | No sample or demo users are shown on the production login page. | Must |

## 2.2 First-login onboarding (3 steps)

| Step | Screen | Fields / content |
|---|---|---|
| 1 | Google sign-in | Handled by Google (account chooser, password if needed). |
| 2 | Tell us about you | Full name (pre-filled from Google, editable) · What do you do? (Salaried employee, Government employee, Business owner, Self-employed / freelancer, Student, Homemaker, Retired, Other → free text) · Mobile number with country code (+91 default; +971, +966, +974, +965, +968, +1, +44, +49, +61). |
| 3 | Monthly income | "How much do you get each month?" amount field with quick-pick chips (₹20,000 / 35,000 / 50,000 / 75,000 / 1,00,000) and a hint that rent and EMIs can be added later in Settings › Fixed monthly. |

| ID | Requirement | Priority |
|---|---|---|
| ONB-01 | Onboarding is shown **only on the first login** of an account. The user cannot reach any module until steps 2 and 3 are complete. | Must |
| ONB-02 | Step indicator shows progress (Step 2 of 3, Step 3 of 3). | Should |
| ONB-03 | Validation: name at least 2 characters; job required ("Other" requires text); +91 numbers must be 10 digits starting 6–9; other codes 6–14 digits; income must be greater than 0. | Must |
| ONB-04 | On a validation error, a clear message is shown and everything already typed is kept. | Must |
| ONB-05 | After step 3, the monthly income is saved as this month's budget using the default category split %, and the user lands on the **Budget Planner** (not the Dashboard) with a "Your budget plan is ready" card. | Must |
| ONB-06 | The ready card offers "Add rent / EMI" (opens Settings › Fixed monthly) and "Got it" (dismisses the card). | Should |
| ONB-07 | If the user leaves after step 2, the next login resumes at step 3 on any device. | Must |
| ONB-08 | Every later login opens the **Dashboard**. | Must |
| ONB-09 | Details can be changed later in Settings › Preferences › Edit details. | Must |
| ONB-10 | A "Not you? Sign out" link is available on onboarding screens. | Should |

**Acceptance criteria**

- [ ] A new Google account sees step 2, then step 3, then the Budget Planner showing the split of the amount entered.
- [ ] The same account signing in again (same or another device) goes directly to the Dashboard.
- [ ] Entering 12345 as an Indian mobile number shows "Enter a valid 10-digit mobile number" and keeps the name and job.
- [ ] No screen in the app ever asks for a password.

---

# 3. M2 — Dashboard

**Purpose:** a read-only overview. The Dashboard has **no add-entry option**; entries are added only in the Financial Tracker.

| ID | Requirement | Priority |
|---|---|---|
| DSH-01 | Filters: View by (Month, Date range, Year), Month picker, From/To dates, Year, Category (multi-select, "All categories"), Type (All / each Type). | Must |
| DSH-02 | Admin sees an extra filter to view one member or everyone; Members only see their own data. | Must |
| DSH-03 | KPI cards for the selected period: Income, Spent, Saved (and savings rate %), To receive, To pay. | Must |
| DSH-04 | Charts: Spending by category (doughnut), Income vs spending trend (bar/line), Budget used by category (progress bars against the plan). | Must |
| DSH-05 | Receivables and payables summary with pending amounts and counts. | Must |
| DSH-06 | Fixed costs coming up this month (name, day, amount) with a link to manage them. | Should |
| DSH-07 | Smart insights: e.g. top spending category, fixed costs as % of salary, categories over budget. | Should |
| DSH-08 | Empty state for accounts with no entries. | Must |
| DSH-09 | All numbers update immediately when filters change, without page reload. | Must |

**Acceptance criteria**

- [ ] Changing the month updates KPIs and all charts to that month only.
- [ ] Selecting two categories shows only those categories in the charts and totals.
- [ ] A Member never sees another member's amounts.
- [ ] There is no button on the Dashboard that creates or edits an entry.

---

# 4. M3 — Budget Planner

**Purpose:** turn the monthly salary/income into a plan. **Fixed costs are deducted first**; the remaining "flexible money" is split across categories by percentage.

## 4.1 Calculation rules

| Item | Rule |
|---|---|
| Salary | Entered amount for the selected month. If none saved: salary entries for that month → previous month's plan → profile income. |
| Fixed costs | Sum of active fixed monthly expenses valid for the month (Settings › Fixed monthly). |
| Flexible money | max(0, Salary − Fixed costs). |
| Category limit | Flexible money × category % ÷ 100. |
| Groups | Needs, Wants, Savings totals = sum of their categories' limits. |
| Max you can spend | Sum of expense-category limits; also shown per day (÷ days in month). |
| Split check | Shows whether the category % adds up to 100%; warns if not. |
| Salary = 0 | All amounts show ₹0 and 0% (no division errors). |

| ID | Requirement | Priority |
|---|---|---|
| BUD-01 | Month picker; plan is stored per user per month. | Must |
| BUD-02 | Large salary/income input; values recalculate as the user types. | Must |
| BUD-03 | Hero stats: Fixed costs (₹ and % of salary), Flexible money, Must save. | Must |
| BUD-04 | "Where your salary goes" bar: Fixed, Needs, Wants, Savings with ₹ and %. | Must |
| BUD-05 | "Fixed every month" list: each fixed cost with category, day, amount, % of salary and Paid / Upcoming status. | Must |
| BUD-06 | "Flexible money split" cards per category: editable %, ₹ amount, % of salary, ₹ per day, spent so far vs limit, overspend in red. | Must |
| BUD-07 | Savings categories show "Move this on salary day — pay yourself first." | Could |
| BUD-08 | **Save plan** stores the month's salary and %; a "Saved plan" badge is shown. | Must |
| BUD-09 | **Reset to ₹0** sets the salary to 0 and restores default % for that month. | Must |
| BUD-10 | First-login "Your budget plan is ready" card (see M1). | Must |

**Acceptance criteria**

- [ ] Salary ₹50,000 with ₹15,000 fixed costs gives flexible money ₹35,000; Food at 18% shows ₹6,300.
- [ ] Reset to ₹0 shows salary 0 and no errors.
- [ ] Saving a plan for one month does not change other months.

---

# 5. M4 — Financial Tracker

**Purpose:** the only place to add, edit and delete money entries, including loans and dues.

| ID | Requirement | Priority |
|---|---|---|
| TRK-01 | Calendar date picker; selecting any date shows **all entries of that month**, grouped by day, with the selected day highlighted. | Must |
| TRK-02 | Month totals at the top: income, spent, to receive, to pay. | Must |
| TRK-03 | Add entry form: Date, **Type** (dropdown from Settings › Types), Category (filtered by the Type's behaviour), Amount, Note. For To receive / To pay: person name and optional due date. | Must |
| TRK-04 | Edit and delete an entry (with confirmation for delete). | Must |
| TRK-05 | Receivables (money lent) and payables (money borrowed) lists with pending/settled status; **Mark settled** records the settled date. | Must |
| TRK-06 | Fixed monthly expenses are auto-added on their day each month and marked as fixed. | Must |
| TRK-07 | Search / filter the list by category or type. | Should |
| TRK-08 | Admin can switch to view a member's tracker (read-only); Members only see their own. | Must |
| TRK-09 | Validation: amount > 0, date required, category required. | Must |

**Acceptance criteria**

- [ ] Choosing 5 March shows every March entry, with 5 March highlighted.
- [ ] An entry of Type "To receive" appears in Receivables until marked settled, then shows "Settled on <date>".
- [ ] A fixed rent of ₹12,000 on day 5 appears automatically in that month's list.

---

# 6. M5 — Reports

**Purpose:** ready-made reports with graphs that can be downloaded as **PDF** and **Excel**.

| Report type | Period | Main content |
|---|---|---|
| Monthly | One month | KPIs, category split, daily trend, budget vs actual, entries list. |
| Week-wise | One week | Day-of-week spend, categories, entries. |
| Custom days | Any From–To range | Same as monthly for the chosen range. |
| Multi-month comparison | Whole months, From–To | Months ranked by spending; top category per month and overall; income/spent/saved trend; salary changes; extra income; savings; loans with "Settled on <date>"; stacked category chart; monthly statement table with totals. |
| Yearly | Calendar year | Month-by-month trend, categories, savings rate. |
| Category | Chosen period + category | One category's spend over time and its entries. |
| Loans & dues | All time | To receive, To pay, Net, lent/borrowed totals, settled vs pending chart, list with settled dates. |

| ID | Requirement | Priority |
|---|---|---|
| REP-01 | Report type selector and period controls appropriate to each type; optional category filter. | Must |
| REP-02 | Admin can run reports for one member or everyone; Members only for themselves. | Must |
| REP-03 | On-screen preview with KPI tiles, highlights and charts before download. | Must |
| REP-04 | **PDF download:** branded header, KPIs, charts as images (captured after animation ends), tables with totals, page numbers. | Must |
| REP-05 | **Excel download:** formatted sheets (summary, statement, categories, entries, loans), currency and % formats, frozen headers, column widths that fit content, no overlapping text, dates correct for the user's time zone. | Must |
| REP-06 | File names describe the report, e.g. "PaisaFlow Monthly report Dec 2026.xlsx". | Should |
| REP-07 | PDF text is in English (German when German is selected) because standard PDF fonts cannot render Indic scripts; the screen follows the chosen language. | Must |

**Acceptance criteria**

- [ ] Multi-month Oct–Dec lists three months ranked by spending with the top category for each.
- [ ] Excel opens with readable columns and no text overflowing into neighbouring cells.
- [ ] A loan settled on 10 Nov shows "Settled on 10 Nov 2026" in both PDF and Excel.

---

# 7. M6 — Settings

Settings is an **expandable group in the sidebar** with six sub-modules.

## 7.1 Fixed monthly

| ID | Requirement | Priority |
|---|---|---|
| FIX-01 | Add, edit, pause and delete fixed monthly expenses: name, category, amount, day of month (1–31), start month, optional end month. | Must |
| FIX-02 | Fixed costs are deducted first in the Budget Planner and auto-added to the Tracker on their day. | Must |
| FIX-03 | Show total per month and % of salary. | Must |

## 7.2 Categories

| ID | Requirement | Priority |
|---|---|---|
| CAT-01 | Add, edit, delete categories: name, Type, group (Need / Want / Save), default split %, colour. | Must |
| CAT-02 | Show the split total and warn when it is not 100%. | Must |
| CAT-03 | Default categories: Rent, Loan EMI, Food, Petrol, Car service, Mobile recharge, Electricity, Shopping, Entertainment, Medical & misc, Emergency fund, Investments / SIP, Salary, Bonus / extra income, Hand loan given, Borrowed. | Must |
| CAT-04 | Only Admin can change shared categories; Members see them read-only. | Must |
| CAT-05 | A category in use cannot be deleted without moving its entries (or must show a clear warning). | Should |

## 7.3 Types

| ID | Requirement | Priority |
|---|---|---|
| TYP-01 | Types are a configurable list (enum) with Add, Edit and Delete. | Must |
| TYP-02 | Each Type has a name, colour and a "Works as" behaviour: Expense (money out), Income (money in), To receive (money lent), To pay (money borrowed), Saving (money set aside). | Must |
| TYP-03 | Defaults: Expense, Income, To receive, To pay, Saving. | Must |
| TYP-04 | Only Admin can change Types. | Must |

## 7.4 Users & roles

| ID | Requirement | Priority |
|---|---|---|
| USR-01 | Admin sees a table of all users: name, email, job, mobile, role, member since. | Must |
| USR-02 | Admin can change a user's role (Admin / Member). An admin cannot remove the last admin. | Must |
| USR-03 | Members see only their own row or no access to this page. | Must |

## 7.5 Preferences

| ID | Requirement | Priority |
|---|---|---|
| PRF-01 | Profile card: Google photo, name, email, job, mobile; **Edit details** opens the same form as onboarding. | Must |
| PRF-02 | Currency symbol, theme (light / dark), compact sidebar. | Should |
| PRF-03 | Load sample data (for exploring) and clear my data (with confirmation). | Could |

## 7.6 Language

| ID | Requirement | Priority |
|---|---|---|
| LNG-01 | Six languages: Malayalam, English, Hindi, Kannada, Tamil, German. | Must |
| LNG-02 | Switching language changes the whole app instantly, including menus, labels, messages, month and weekday names. | Must |
| LNG-03 | Choice is saved and restored on every device. | Must |

**Acceptance criteria**

- [ ] Adding a Type "Gift received" that works as Income makes it available in the Tracker and counted as income in reports.
- [ ] Switching to Tamil changes the sidebar, forms and toasts to Tamil without reloading.

---

# 8. M7 — Shared platform requirements

| Area | Requirement |
|---|---|
| Design | Modern light theme with a dark-mode toggle; smooth page and card animations; consistent brand colour (#1240E0). |
| Responsive | Works from 360 px phones to large desktops; sidebar becomes a drawer on mobile; tables scroll horizontally; touch targets ≥ 44 px. |
| Data & sync | Central hosted database. All data saved to the user's account and restored on any device after Google sign-in. Shows a "Saved to your account" status and a clear error if saving fails. |
| Security | Row-level security: a Member can read/write only their own rows; Admin can read all. Role changes only by an Admin. No passwords stored. HTTPS only. |
| Privacy | Mobile number and job are visible only to the user and Admins. |
| Performance | First screen in under 3 s on 4G; filters and charts update in under 300 ms for a year of data. |
| Accessibility | Keyboard navigation, visible focus, labels on all inputs, sufficient colour contrast in both themes. |
| Browsers | Latest Chrome, Edge, Safari, Firefox; Android Chrome and iOS Safari. |

## 8.1 Data entities

| Entity | Key fields |
|---|---|
| Profile | id (Google user), email, full_name, avatar_url, role, job, phone_cc, phone, monthly_income, onboarded_at, preferences (language, theme, currency), created_at |
| Entry | id, user_id, date, type_id, category_id, amount, note, person (loans), due_date, settled_at, fixed_id |
| Budget | user_id, month (YYYY-MM), salary, split % per category |
| Fixed expense | id, user_id, name, category_id, amount, day, from_month, until_month, active |
| Category | id, name, type_id, group (need/want/save), default %, colour |
| Type | id, name, behaviour (expense/income/receivable/payable/saving), colour |

## 8.2 Recommended technology

Front end: the HTML mockup (PaisaFlow-mockup.html) as the UI reference, built as a single-page web app. Back end: Supabase (Postgres, Auth with the Google provider, row-level security). Charts: Chart.js; PDF: jsPDF + AutoTable; Excel: ExcelJS. The starter package PaisaFlow-login.zip contains the Google login page, the first-login details page, the auth guard and the database schema.

## 8.3 Assumptions and constraints

- Each user has a Google account.
- Default currency is Indian Rupee (₹).
- One workspace per deployment; the first user to sign in is Admin.
- Amounts are entered manually; there is no bank integration in this release.
