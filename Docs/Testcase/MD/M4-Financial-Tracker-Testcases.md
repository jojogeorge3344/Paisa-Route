# M4 Financial Tracker — Test Cases

Version 1.0 · 14 December 2026 · Baseline: Google Drive design (ADR-001). Spec Ref points to [Test-Spec](../../Test-Spec/M4-Test-Spec.md), FRD and BRD IDs.

Positive: 14 · Negative: 13 · Total: 27

| TC ID | Feature / Screen | Scenario | Type | Preconditions | Steps | Test Data | Expected Result | Priority | Spec Ref | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-M4-P01 | Add entry | Add an expense | Positive | Onboarded; Tracker on 10 Dec 2026 | 1. Type Expense<br>2. Category Food<br>3. Amount 450<br>4. Note " Dinner "<br>5. Add entry | Food ₹450 | Row under "10 Dec · Thu"; note "Dinner"; toast "Entry added" | High | TRK-03, TC-M4-011, TC-M4-101 |  |  |
| TC-M4-P02 | Add entry | Add a To receive loan | Positive | On Tracker | 1. Type To receive<br>2. Person "Ravi"<br>3. Due 20 Dec 2026<br>4. Amount 2,000<br>5. Add entry | Ravi ₹2,000 | Row with person, status pending "due 20 Dec"; To receive +₹2,000 | High | WF-04, TC-M4-012 |  |  |
| TC-M4-P03 | Add entry | Changing Type filters categories | Positive | On Tracker | 1. Change Type to Income | - | Category list shows only income categories (e.g. Salary) | Medium | FRD §7.2, TC-M4-010 |  |  |
| TC-M4-P04 | Add entry | Note exactly 120 characters | Positive | On Tracker | 1. Enter 120-character note with valid fields<br>2. Add entry | 120 chars | Entry added | Low | TC-M4-008 |  |  |
| TC-M4-N01 | Add entry | Amount invalid | Negative | On Tracker | 1. Enter amount<br>2. Add entry | "", 0, -5, 12.5 | Each: "Enter an amount"; nothing saved | High | TRK-09, TC-M4-005, TC-M4-006 |  |  |
| TC-M4-N02 | Add entry | Category missing | Negative | On Tracker | 1. Leave Category empty<br>2. Add entry | - | "Pick a category" | High | TC-M4-003 |  |  |
| TC-M4-N03 | Add entry | Category does not match Type | Negative | On Tracker | 1. Type Income with category Food (expense) | t-inc + c-food | "Pick a category" | Medium | OP-M4-4, TC-M4-004 |  |  |
| TC-M4-N04 | Add entry | Invalid date | Negative | On Tracker | 1. Clear the date (or enter 30 Feb)<br>2. Add entry | ""; 2026-02-30 | "Pick a date" | Medium | TC-M4-001, TC-M4-002 |  |  |
| TC-M4-N05 | Add entry | Loan without person | Negative | On Tracker | 1. Type To receive<br>2. Person spaces only<br>3. Add entry | "  " | "Enter a name" | High | TC-M4-007 |  |  |
| TC-M4-N06 | Add entry | Note too long | Negative | On Tracker | 1. Enter 121-character note<br>2. Add entry | 121 chars | "Note can be up to 120 characters" | Medium | TC-M4-008 |  |  |
| TC-M4-N07 | Add entry | Several errors show the first | Negative | On Tracker | 1. Leave category and amount empty<br>2. Add entry | - | Only "Pick a category" | Low | TC-M4-009 |  |  |
| TC-M4-P05 | Edit / delete | Edit entry | Positive | Food ₹450 entry exists | 1. Tap Edit<br>2. Change amount to 500<br>3. Save changes | 500 | Title "Edit entry" during edit; toast "Entry updated"; same row updated | High | TRK-04, TC-M4-102 |  |  |
| TC-M4-P06 | Edit / delete | Edit date into next year | Positive | Entry on 30 Dec 2026 | 1. Edit date to 2 Jan 2027<br>2. Save changes | 2027-01-02 | Entry moves to Jan 2027; not left in Dec 2026 | Medium | ADR-011, TC-M4-104 |  |  |
| TC-M4-P07 | Edit / delete | Delete entry | Positive | Entry exists | 1. Tap Delete<br>2. Confirm "Delete this entry?" | - | Row gone; toast "Entry deleted" | High | TC-M4-103 |  |  |
| TC-M4-N08 | Edit / delete | Cancel delete | Negative | Entry exists | 1. Tap Delete<br>2. Cancel the confirm | - | Row kept unchanged | Medium | TRK-04 |  |  |
| TC-M4-P08 | Loans | Mark To receive settled | Positive | To receive ₹2,000 Ravi due 10 Dec; today 13 Dec | 1. Check row<br>2. Tap Mark settled | - | Before: "overdue 10 Dec 2026" in red; after: toast "Marked as received today", "Settled on 13 Dec 2026", To receive −₹2,000 | High | WF-04, TC-M4-110 |  |  |
| TC-M4-P09 | Loans | Mark To pay settled | Positive | Open To pay loan | 1. Tap Mark settled | - | Toast "Marked as paid today" | Medium | TC-M4-111 |  |  |
| TC-M4-N09 | Loans | Loan without due date never overdue | Negative | Open loan with no due date, dated long ago | 1. View the row | - | Shown pending, not overdue | Low | OP-M4-2, TC-M4-020 |  |  |
| TC-M4-P10 | Calendar | Pick a date shows the whole month | Positive | Entries across March 2026 | 1. Pick 5 Mar 2026 | - | Every March 2026 entry shown, grouped by day newest first, 5 Mar highlighted | High | TRK-01, TC-M4-113 |  |  |
| TC-M4-P11 | Search | Filter by category and text | Positive | Mixed entries | 1. Filter Food<br>2. Search "ravi" | "ravi" | Only Food rows; then rows whose note/person/category contain "ravi" (any case) | Low | TRK-07, TC-M4-025 |  |  |
| TC-M4-P12 | Fixed auto-post | Fixed expense posted on its day | Positive | Fixed rent ₹12,000 day 5 | 1. Open app on the 5th | - | Rent entry added once with "Fixed" badge | High | TRK-06, TC-M4-201, TC-M4-105 |  |  |
| TC-M4-P13 | Fixed auto-post | Day 31 in short months | Positive | Fixed day 31 | 1. Open app on last day of Apr 2026 / Feb 2027 / Feb 2028 | - | Posted 30 Apr 2026, 28 Feb 2027, 29 Feb 2028 | Medium | FR-20, TC-M4-027 |  |  |
| TC-M4-N10 | Fixed auto-post | Not posted before its day | Negative | Fixed day 5; today 4 Dec | 1. Open app | - | No entry yet | Medium | TC-M4-028 |  |  |
| TC-M4-N11 | Fixed auto-post | Deleted fixed entry not recreated | Negative | Dec rent auto-posted | 1. Delete it (confirm "Delete this fixed entry for this month only? It will not be added again for this month.")<br>2. Reload | - | Not re-added in Dec 2026 | High | FR-20, TC-M4-106 |  |  |
| TC-M4-N12 | Fixed auto-post | Paused / ended fixed not posted | Negative | Fixed paused; another ended Nov 2026 | 1. Open app in Dec | - | Nothing posted for either | Medium | TC-M4-033 |  |  |
| TC-M4-N13 | Security | HTML in note shown as text | Negative | On Tracker | 1. Add entry with note | `<img src=x onerror=alert(1)>` | Note shown as plain text; no script runs | High | TC-M4-204 |  |  |
| TC-M4-P14 | Offline | Work offline then sync | Positive | Airplane mode | 1. Add, edit, delete, mark settled<br>2. Reconnect | - | All changes saved to Google Drive after sync; nothing lost | High | TC-M4-206 |  |  |
