# M6 Settings — Test Cases

Version 1.0 · 14 December 2026 · Baseline: Google Drive design (ADR-001). Spec Ref points to [Test-Spec](../../Test-Spec/M6-Test-Spec.md), FRD and BRD IDs.

Positive: 14 · Negative: 12 · Total: 26

| TC ID | Feature / Screen | Scenario | Type | Preconditions | Steps | Test Data | Expected Result | Priority | Spec Ref | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-M6-P01 | Fixed monthly | Add fixed expense | Positive | Today 13 Dec 2026 | 1. Settings › Fixed monthly<br>2. Name "House rent", Rent, ₹12,000, day 5, starts Dec 2026<br>3. Add | - | Toasts "Fixed expense added" and "Saved · added to the tracker: 1"; rent entry dated 5 Dec in Tracker | High | FIX-01, TC-M6-101 |  |  |
| TC-M6-P02 | Fixed monthly | Edit amount affects future only | Positive | Dec rent already posted | 1. Edit amount 12,000 → 13,000<br>2. Save | 13000 | Toast "Fixed expense saved — future months use the new amount"; Dec entry stays ₹12,000; Jan plan uses ₹13,000 | High | WF-06, TC-M6-103 |  |  |
| TC-M6-P03 | Fixed monthly | Input clean-up | Positive | - | 1. Add fixed | Name "  Car EMI  ", amount 9500.6, day 45 | Saved as "Car EMI", ₹9,501, day 31 | Low | TC-M6-005 |  |  |
| TC-M6-N01 | Fixed monthly | Required fields missing | Negative | - | 1. Leave name, amount or start month empty<br>2. Add | Name "" / amount 0 / start empty or not YYYY-MM (text box in Firefox, desktop Safari) | "Fill in name, amount and start month" | High | TC-M6-003 |  |  |
| TC-M6-N02 | Fixed monthly | End before start | Negative | - | 1. Starts Dec 2026, Ends Nov 2026<br>2. Add | - | "End month is before the start month" | High | TC-M6-004 |  |  |
| TC-M6-P04 | Fixed monthly | Delete keeps posted entries | Positive | Dec rent posted | 1. Delete House rent (confirm) | - | Toast "Fixed expense deleted"; Dec entry still there; not posted in Jan | Medium | TC-M6-104 |  |  |
| TC-M6-N03 | Fixed monthly | Paused fixed not posted | Negative | - | 1. Add Gym ₹1,500 day 5 with Active unticked | - | No entry in Tracker; resuming posts it | Medium | TC-M6-102 |  |  |
| TC-M6-P05 | Categories | Add category | Positive | - | 1. Settings › Categories<br>2. Add "Gym", Expense, Want, 5%, #123456 | - | Toast "Category added"; "Split total 105%" shown in red | High | CAT-01, TC-M6-107 |  |  |
| TC-M6-N04 | Categories | Duplicate category name | Negative | "Food" exists | 1. Add "  food " | "  food " | "That category already exists" | High | TC-M6-006 |  |  |
| TC-M6-P06 | Categories | Save category keeping own name | Positive | - | 1. Edit Food without changing name<br>2. Save | - | Saved (no duplicate error) | Low | TC-M6-006 |  |  |
| TC-M6-N05 | Categories | Split % out of range | Negative | - | 1. Add category with Split % | 140; -5 | Stored as 100 and 0 | Medium | TC-M6-007 |  |  |
| TC-M6-P07 | Categories | Delete category in use | Positive | Shopping used by 4 entries | 1. Delete Shopping<br>2. Confirm | - | Confirm mentions "Entries using it will show as “Uncategorised”."; toast "Category deleted"; entries show "Uncategorised" | Medium | CAT-05, TC-M6-106 |  |  |
| TC-M6-P08 | Types | Add type | Positive | - | 1. Settings › Types<br>2. Add "Refund" works as Income | - | Toast "Type added — pick it when you add a category"; Refund in Category type list | Medium | TYP-01, TC-M6-107 |  |  |
| TC-M6-N06 | Types | Duplicate type name | Negative | "Expense" exists | 1. Add "EXPENSE" | - | "That type already exists" | Medium | TC-M6-008 |  |  |
| TC-M6-N07 | Types | Delete last type | Negative | Only one live type | 1. Delete it | - | "Keep at least one type" | Medium | TC-M6-009 |  |  |
| TC-M6-N08 | Types | Delete type used by categories | Negative | Expense used by 10 categories | 1. Delete Expense | - | Blocked: "“Expense” · categories: 10 · change their type first" | Medium | TC-M6-010 |  |  |
| TC-M6-P09 | Backup | Back up now | Positive | Pending changes | 1. Tap Back up now | - | Chip "Saving…" then "Saved to Google Drive · [time]" | Medium | TC-M6-110 |  |  |
| TC-M6-P10 | Backup | Restore newer wins | Positive | Backup file has X=500 and Y; local X=700 (newer) | 1. Restore from file | - | X stays 700; Y added; toast "Backup restored: 1 entries" | High | ADR-016, TC-M6-112 |  |  |
| TC-M6-N09 | Backup | Restore a non-PaisaFlow file | Negative | - | 1. Restore a random file | "not json" | "This file is not a PaisaFlow backup" | High | TC-M6-016 |  |  |
| TC-M6-N10 | Backup | Restore another account's backup | Negative | - | 1. Restore backup of a different Google account | - | "This backup belongs to a different Google account" | High | TC-M6-017 |  |  |
| TC-M6-N11 | Delete my data | Confirm requires exact DELETE | Negative | - | 1. Delete my data<br>2. Type "delete" | "delete" | Confirm disabled; enabled only for "DELETE" | High | TC-M6-113 |  |  |
| TC-M6-P11 | Delete my data | Delete all data | Positive | Drive has meta and two year files | 1. Type DELETE, confirm | - | All Drive files and local data deleted; toast "Your data was deleted"; back to Login | High | ADR-017, TC-M6-114 |  |  |
| TC-M6-N12 | Delete my data | Delete while offline | Negative | Network off | 1. Run Delete my data | - | Error toast; local and Drive data intact | High | TC-M6-115 |  |  |
| TC-M6-P12 | Preferences | Theme, currency, compact sidebar | Positive | - | 1. Dark theme<br>2. Currency "$"<br>3. Compact sidebar | - | Amounts show "$"; sidebar icons only; theme dark | Low | PRF-02, TC-M6-118 |  |  |
| TC-M6-P13 | Preferences | Load sample data | Positive | Empty account | 1. Load sample data | - | Toast "Sample data loaded into your account"; button hidden afterwards | Low | TC-M6-116 |  |  |
| TC-M6-P14 | Language | Change language syncs to other device | Positive | Two devices | 1. Select Hindi on device A | - | A re-renders in Hindi with toast "Language changed"; B opens in Hindi after sync | Medium | LNG-02, TC-M6-117 |  |  |
