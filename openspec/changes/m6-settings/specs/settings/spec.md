# Spec Delta: settings

## Purpose

Lets each user manage their own fixed monthly costs, categories, types, preferences, language and data (backup, restore, delete) on screens S8–S12 under `#settings/*`. Detailed design: [Docs/LLD/M6-LLD.md](../../../../../Docs/LLD/M6-LLD.md).

## ADDED Requirements

### Requirement: Settings routes
When the user is onboarded, the routes `#settings/fixed`, `#settings/categories`, `#settings/types`, `#settings/prefs` and `#settings/lang` SHALL render screens S8, S9, S10, S11 and S12 inside the app shell, not the placeholder. There SHALL be no Users & roles screen. (FRD §9, DP screen table, ADR-001; TC-M6-201 manual)

#### Scenario: Open a settings screen
- **WHEN** an onboarded user opens `#settings/fixed`
- **THEN** the card "Fixed monthly expenses" is shown inside the app shell

### Requirement: Seed types and categories
A new account's seeds SHALL be the 5 types `t-exp` Expense, `t-inc` Income, `t-rcv` To receive, `t-pay` To pay, `t-sav` Saving and the 16 categories of M6-LLD §2.2 with their names, groups, split % and colours, each with `updatedAt` 0, `deviceId` "seed", not deleted, and a `kind` equal to its type's. Seed ids SHALL equal the sync layer's seed id set. Each request SHALL return an independent copy. (CAT-03, TYP-03, ADR-015, OP-M6-1; TC-M6-001)

#### Scenario: Seeds are fixed and stable (TC-M6-001)
- **WHEN** the seed lists are requested twice and the first copy is changed
- **THEN** both start equal with 5 types and 16 categories, every category's kind matches its type, and the second copy still names `t-exp` "Expense"

#### Scenario: Seed split total
- **WHEN** the split total of the seed categories is computed
- **THEN** it is 100

### Requirement: Seed merge behaviour
Seed records SHALL merge like any record: a tombstoned seed SHALL beat a re-seed, a rename SHALL beat the seed, and two offline onboardings SHALL merge to 5 types and 16 categories. (ADR-015, ADR-018; TC-M6-014, TC-M6-108, TC-M6-109)

#### Scenario: Tombstone beats re-seed (TC-M6-014)
- **WHEN** device A has `c-food` deleted at `updatedAt` 5 and device B has the seed `c-food`
- **THEN** the merge keeps `c-food` deleted

#### Scenario: Rename beats seed (TC-M6-108)
- **WHEN** device A renamed `c-food` to "Groceries" at `updatedAt` 7 and device B has the seed
- **THEN** the merged file has one `c-food` named "Groceries"

#### Scenario: Two offline onboardings (TC-M6-109)
- **WHEN** two seeded meta files are merged
- **THEN** the result has 5 types and 16 categories

### Requirement: Category label
Wherever an entry or fixed expense shows its category, the label SHALL be the live category's name, or "Uncategorised" (translated) when the category is deleted or missing. The Financial Tracker SHALL use this rule. (CAT-05, FRD §9.2, OP-M6-2, D-27; TC-M6-011, TC-M6-106; QA TC-M6-P07)

#### Scenario: Deleted or missing category (TC-M6-011)
- **WHEN** the label is asked for `c-food`, for a tombstoned category id and for an unknown id
- **THEN** the results are "Food", "Uncategorised" and "Uncategorised"

### Requirement: Fixed expense form
S8 SHALL offer: Name (required, placeholder "e.g. Car loan EMI"), Category (live expense categories, default Rent), Amount / month (min 1), Day of month (1–31, default 1), Starts (default current month), Ends (optional) and "Active (untick to pause)" (default checked). (FIX-01, FRD §9.1, OP-M6-4; TC-M6-005; QA TC-M6-P03)

#### Scenario: Form defaults
- **WHEN** the user opens `#settings/fixed` on 2026-12-13
- **THEN** Category is "Rent", Day of month is 1, Starts is 2026-12 and Active is checked

### Requirement: Fixed expense validation
A fixed expense SHALL be saved with a trimmed name, a whole-rupee amount (rounded) and a day clamped to 1–31 (empty → 1). Missing name, amount ≤ 0 or no start SHALL show "Fill in name, amount and start month"; an end before the start SHALL show "End month is before the start month"; an empty end SHALL mean no end. A category that is not a live expense category SHALL become the first live one. The form SHALL keep typed values on error. (FIX-01; TC-M6-003, 004, 005; QA TC-M6-N01, N02, P03)

#### Scenario: Required fields (TC-M6-003, TC-M6-N01)
- **WHEN** the user saves with an empty name, or amount 0, or no start month
- **THEN** the toast "Fill in name, amount and start month" is shown and nothing is saved

#### Scenario: End before start (TC-M6-004, TC-M6-N02)
- **WHEN** Starts is 2026-12 and Ends is 2026-11
- **THEN** the toast "End month is before the start month" is shown; Ends 2026-12 or empty is accepted

#### Scenario: Clean-up (TC-M6-005, TC-M6-P03)
- **WHEN** the user adds name "  Car EMI  ", amount 9500.6 and day 45
- **THEN** the row shows "Car EMI", ₹9,501 and "day 31"

#### Scenario: Category not a live expense category
- **WHEN** the submitted category is `c-salary`, or `c-rent` after it was deleted
- **THEN** the saved category is `c-rent`, or `c-loan-emi` respectively

### Requirement: Add fixed expense
Adding a valid fixed expense SHALL store it with id `f-<uuid>`, then run the tracker's fixed-cost auto-post and toast "Fixed expense added"; when the auto-post added n > 0 entries it SHALL also toast "Saved · added to the tracker: <n>". (FIX-01, FIX-02, FR-20, ADR-012; TC-M6-101; QA TC-M6-P01)

#### Scenario: Add posts this month (TC-M6-101, TC-M6-P01)
- **WHEN** on 2026-12-13 the user adds House rent, Rent, 12000, day 5, Starts 2026-12
- **THEN** the toasts "Fixed expense added" and "Saved · added to the tracker: 1" are shown, entry `e-fix-<id>-2026-12` dated 2026-12-05 exists, and meta and the 2026 entries file reach Drive

### Requirement: Edit, pause and resume fixed expense
Saving an edit SHALL keep the id, store the new values, run the auto-post and toast "Fixed expense saved — future months use the new amount" (plus the added toast when n > 0). Entries already posted SHALL keep their old amount. A paused definition SHALL post nothing; a month whose auto entry exists or was deleted SHALL never be re-posted. (FIX-01, FIX-02, WF-06 step 2, OP-M6-15, ADR-012; TC-M6-102, 103, 119; QA TC-M6-N03, P02)

#### Scenario: Paused then resumed (TC-M6-102, TC-M6-N03)
- **WHEN** the user adds Gym 1500 day 5 with Active unticked, then edits it, ticks Active and saves
- **THEN** no entry exists after the add; after the save the toasts "Fixed expense saved — future months use the new amount" and "Saved · added to the tracker: 1" are shown

#### Scenario: New amount for future months only (TC-M6-103, TC-M6-P02)
- **WHEN** House rent posted for December at 12000 is edited to 13000
- **THEN** the December entry stays 12000, no "added to the tracker" toast is shown, and the January 2027 budget uses 13,000

#### Scenario: Deleted auto entry is not re-posted (TC-M6-119)
- **WHEN** the December auto entry was deleted in the tracker and the definition is saved again
- **THEN** no December entry is posted

### Requirement: Delete fixed expense
Delete SHALL confirm "Delete “<name>”? Entries already added stay in your history; no new ones will be added.", then tombstone only the definition and toast "Fixed expense deleted". Entries it already posted SHALL stay unchanged. (FIX-01, FRD §9.1; TC-M6-104; QA TC-M6-P04)

#### Scenario: Delete keeps posted entries (TC-M6-104, TC-M6-P04)
- **WHEN** the user deletes House rent and confirms
- **THEN** the toast "Fixed expense deleted" is shown, the definition is deleted, and its December entry is still live

### Requirement: Fixed list and totals
Each S8 row SHALL show the category label, "day N", start → end or "no end", the amount, a "Paused" pill when paused and "N% of salary" = round(amount ÷ salary × 100), 0 when salary is 0 (salary of the current month's budget). "Total every month" SHALL sum the definitions valid this month · "N% of salary". With none: "No fixed expenses yet.". (FIX-03, OP-M6-13; TC-M6-105)

#### Scenario: Total uses only this month's definitions (TC-M6-105)
- **WHEN** salary is 50000 and fixed are 12000 active, 9500 from 2027-01 and 3000 paused
- **THEN** "Total every month" shows ₹12,000 · "24% of salary", and the 12000 row shows "24% of salary"

#### Scenario: Empty list
- **WHEN** there is no live fixed expense
- **THEN** S8 shows "No fixed expenses yet."

### Requirement: Category form and validation
S9 SHALL offer Name (required, placeholder "e.g. Gym membership"), Type (live types, default Expense), Group Need/Want/Save (default Need; "None" only for non expense/saving types), Split % 0–100 step 1 default 0 (hidden for non expense/saving) and Colour (default `#1240E0`). A trimmed, case-insensitive duplicate among live categories (self excluded) SHALL show "That category already exists". (CAT-01, OP-M6-5; TC-M6-006, 007; QA TC-M6-N04, P06, N05)

#### Scenario: Duplicate name (TC-M6-006, TC-M6-N04)
- **WHEN** the user adds "  food "
- **THEN** the toast "That category already exists" is shown

#### Scenario: Save itself unchanged (TC-M6-P06)
- **WHEN** the user edits Food and saves without changes
- **THEN** the toast "Category saved" is shown

#### Scenario: Deleted name is free
- **WHEN** a category "Gym" was deleted and the user adds "Gym"
- **THEN** it is added

#### Scenario: Normalised values (TC-M6-007, TC-M6-N05)
- **WHEN** Split % 140 or -5 is saved for an expense category, or colour "red"
- **THEN** 100, 0 and `#1240E0` are stored; an income category stores group none and split 0

#### Scenario: Group None only for non expense/saving
- **WHEN** Type is Income
- **THEN** Group offers "None" and Split % is hidden; with Type Expense there is no "None"

### Requirement: Add and save category
Add SHALL store id `c-<uuid>` with the type's kind and toast "Category added". Save SHALL first fetch every known year, then store the category and update its entries' type and kind in one transaction, and toast "Category saved". A failed write SHALL show "Couldn't save. Try again." and change nothing. (CAT-01, CAT-02, OP-M6-6, M6-LLD §6; TC-M6-013, TC-M6-107; QA TC-M6-P05)

#### Scenario: Add pushes split over 100 (TC-M6-107, TC-M6-P05)
- **WHEN** the user adds Gym, Expense, Want, 5, `#123456`
- **THEN** the toast "Category added" is shown, the id matches `c-<uuid>`, kind is expense, and the pill reads "Split total 105%" in red

#### Scenario: Type change cascades to entries (TC-M6-013)
- **WHEN** a category moves from Expense to Income
- **THEN** its live entries get type `t-inc` and kind income; other entries and tombstones are unchanged

### Requirement: Split total
The S9 header pill SHALL read "Split total X%", X = sum of split % over live expense and saving categories, green at 100 and red otherwise. (CAT-02; TC-M6-002; QA TC-M6-P05)

#### Scenario: Deleted category leaves the total (TC-M6-002)
- **WHEN** `c-car-service` (6%) is deleted from the seed categories
- **THEN** the split total is 94 and the pill is red

### Requirement: Delete category
Delete SHALL confirm "Delete category “<name>”?", adding " Entries using it will show as “Uncategorised”." when entries or fixed use it, then tombstone it and toast "Category deleted". Entries SHALL be kept and labelled "Uncategorised"; the budget SHALL ignore its weight. (CAT-05, OP-M6-2, OP-M6-11; TC-M6-106; QA TC-M6-P07)

#### Scenario: Delete in-use category (TC-M6-106, TC-M6-P07)
- **WHEN** the user deletes Shopping, which has 4 entries, and confirms
- **THEN** the confirm contains " Entries using it will show as “Uncategorised”.", the toast "Category deleted" is shown, and the tracker shows "Uncategorised" on those 4 rows

### Requirement: Category list
S9 SHALL show filter chips "All types" and "<name> · <count>" per live type, and a table of Name (colour dot), Type, Group (Need/Want/Save or "—"), Split % (or "—") with Edit and Delete. (CAT-01, M6-LLD §5.2)

#### Scenario: Type filter chips
- **WHEN** S9 opens with the seed categories
- **THEN** the chips include "All types" and "Expense · 10"

### Requirement: Type form and validation
S10 SHALL offer Type name (required, placeholder "e.g. Refund, Gift received, Investment"), Works as (Expense, Income, To receive, To pay, Saving; default Expense; invalid → Expense) and Colour (default `#1240E0`). A case-insensitive duplicate among live types (self excluded) SHALL show "That type already exists". (TYP-01, TYP-02, FRD §9.3; TC-M6-008; QA TC-M6-N06)

#### Scenario: Duplicate type (TC-M6-008, TC-M6-N06)
- **WHEN** the user adds "EXPENSE"
- **THEN** the toast "That type already exists" is shown

### Requirement: Add and save type
Add SHALL store id `t-<uuid>` and toast "Type added — pick it when you add a category". Save SHALL first fetch every known year, then store the type and cascade the kind to its categories and their entries (loan entries with no status become open) in one transaction, and toast "Type saved". (TYP-01, ADR-015, OP-M6-6; TC-M6-012, TC-M6-107; QA TC-M6-P08)

#### Scenario: New type appears in S9 (TC-M6-107, TC-M6-P08)
- **WHEN** the user adds Refund working as Income
- **THEN** the toast "Type added — pick it when you add a category" is shown and the S9 Type select lists "Refund"

#### Scenario: Kind cascade (TC-M6-012)
- **WHEN** a user type changes from Expense to To pay
- **THEN** its categories get kind payable and their entries get kind payable with status open

#### Scenario: Cascade reaches a year only on Drive (Review Focus 2)
- **WHEN** a 2025 entry of that type exists only on Drive and the type is saved as To pay
- **THEN** that entry becomes payable and open, and the toast "Type saved" is shown

### Requirement: Delete type
A type used by live categories SHALL NOT be deleted: toast "“<name>” · categories: <n> · change their type first". The last live type SHALL NOT be deleted: "Keep at least one type". Otherwise confirm "Delete type “<name>”?", tombstone it and toast "Type deleted". (TYP-01, ADR-015, OP-M6-3; TC-M6-009, 010; QA TC-M6-N07, N08)

#### Scenario: Type in use (TC-M6-010, TC-M6-N08)
- **WHEN** the user deletes Expense
- **THEN** the toast "“Expense” · categories: 10 · change their type first" is shown and nothing is deleted

#### Scenario: Last type (TC-M6-009, TC-M6-N07)
- **WHEN** only one live type exists and no category uses it
- **THEN** the toast "Keep at least one type" is shown

### Requirement: Type list
S10 SHALL show "Types" with the help text and pill "N types", a table of Type, Works as, Categories (live count) and Entries (count on this device), and the note "A type that still has categories can't be deleted. Move those categories to another type first." (TYP-01, M6-LLD §5.3)

#### Scenario: Type table
- **WHEN** S10 opens with the seeds
- **THEN** the pill reads "5 types" and Expense shows 10 categories

### Requirement: Profile and preferences
S11 SHALL show the Google photo, name, job, phone and email (email and phone never translated) and "Edit details" opening `#settings/details`. Theme Light/Dark SHALL apply at once; currency `₹ $ € AED £` SHALL change only the symbol; Compact sidebar SHALL collapse the sidebar. Each SHALL be saved in synced preferences. (PRF-01, PRF-02, ONB-09, OP-M6-8; TC-M6-118, TC-M6-202 manual; QA TC-M6-P12)

#### Scenario: Theme, currency, compact sidebar (TC-M6-118, TC-M6-P12)
- **WHEN** the user picks Dark, then `$`, then turns Compact sidebar on
- **THEN** the page uses the dark theme, amounts on S8 start with `$`, the nav labels are hidden, and the preferences' `updatedAt` increased

#### Scenario: Edit details
- **WHEN** the user taps "Edit details"
- **THEN** the route becomes `#settings/details`

### Requirement: Load sample data
"Load sample data" SHALL be visible only with no live entries and no live fixed. It SHALL add current and previous month entries in Food, Petrol, Shopping, Salary and one hand loan (open), plus fixed "House rent" (Rent) and "Car loan EMI" (Loan EMI), skipping deleted categories and never replacing records, then toast "Sample data loaded into your account". (PRF-03, OP-M6-7; TC-M6-116; QA TC-M6-P13)

#### Scenario: Sample data on an empty account (TC-M6-116, TC-M6-P13)
- **WHEN** an account with only a deleted entry taps "Load sample data"
- **THEN** the toast "Sample data loaded into your account" is shown, the entries and 2 fixed exist, the deleted entry is untouched and the button is gone

#### Scenario: Deleted category skipped
- **WHEN** Food is deleted and sample data is built
- **THEN** no sample entry uses Food

### Requirement: Backup card
S11 SHALL show the account email, the last backup time (relative) or "Not backed up yet" (proposed), the sync chip and the live entry count. "Back up now" SHALL sync at once from the tap, show "Saving…" then "Saved to Google Drive · <time>" or the offline / token / failed chip, and stay disabled until done. (DP §8, ADR-016; TC-M6-110; QA TC-M6-P09)

#### Scenario: Back up now (TC-M6-110, TC-M6-P09)
- **WHEN** a change is pending and the user taps "Back up now" twice quickly
- **THEN** the chip shows "Saving…" then "Saved to Google Drive · …", and one sync run uploads

#### Scenario: Never backed up
- **WHEN** this device has never synced
- **THEN** the card shows "Not backed up yet" and the count of live entries

### Requirement: Download backup
"Download a copy (JSON)" SHALL first fetch every known year, then save `PaisaFlow backup YYYY-MM-DD.json` with app, kind, schema, export time, account `sub` and email, meta without sync data, and every entry including tombstones; toast "Backup file saved." (proposed), or offline "Backup file saved. Older years not on this device are missing." (proposed). (ADR-016; TC-M6-015, TC-M6-111)

#### Scenario: Round trip (TC-M6-015)
- **WHEN** a backup is built on 2026-12-13 and parsed for the same account
- **THEN** it has app PaisaFlow, kind backup, schema 1, no meta sync data, the same live and deleted entries, and the name "PaisaFlow backup 2026-12-13.json"

#### Scenario: Includes a year not on this device (TC-M6-111)
- **WHEN** Drive has 2025 and 2026 files and only 2026 is cached
- **THEN** the downloaded file has entries of both years and the toast "Backup file saved." is shown

#### Scenario: Download offline
- **WHEN** Drive cannot be reached
- **THEN** the file is still saved and the toast "Backup file saved. Older years not on this device are missing." is shown

### Requirement: Restore file checks
A restore file that is not JSON, lacks the PaisaFlow backup header, exceeds 50 MB or cannot be read SHALL show "This file is not a PaisaFlow backup". A file of another account SHALL show "This backup belongs to a different Google account". Invalid records (including tombstones without a valid date) SHALL be skipped and counted; non-list fields SHALL count as empty. (ADR-016, OP-M6-12, D-29; TC-M6-016, 017, 018; QA TC-M6-N09, N10)

#### Scenario: Not a backup (TC-M6-016, TC-M6-N09)
- **WHEN** the user picks a file containing "not json"
- **THEN** the toast "This file is not a PaisaFlow backup" is shown and nothing changes

#### Scenario: Other account (TC-M6-017, TC-M6-N10)
- **WHEN** the backup's account differs from the signed-in one
- **THEN** the toast "This backup belongs to a different Google account" is shown

#### Scenario: Damaged records (TC-M6-018)
- **WHEN** a backup has three entries: one valid, one with amount -5 and one with no id
- **THEN** one entry is kept and two are counted as skipped

#### Scenario: Malformed fields (Review Focus 3)
- **WHEN** a backup has `meta.categories` "x" and entries with amount "500", `updatedAt` "5" or date 2026-13-45
- **THEN** categories count as empty, those entries are skipped and counted, and nothing crashes

### Requirement: Restore by merge
After a valid file the confirm SHALL read "Add back anything missing from this backup of <date>? Newer changes are kept." (proposed) plus "<k> damaged records will be skipped." (proposed) when k > 0. Restore SHALL merge record by record without restamping, keep newer local changes, queue only meta and year files for upload, be idempotent, and toast "Backup restored: <n> entries" (proposed). (ADR-016, ADR-018; TC-M6-112; QA TC-M6-P10)

#### Scenario: Newer local kept, missing added (TC-M6-112, TC-M6-P10)
- **WHEN** local X is 700 (newer) and the backup has X 500 (older) and a missing 2025 entry Y
- **THEN** the toast "Backup restored: 1 entries" is shown, X stays 700, Y keeps its own `updatedAt` and device, and meta and the 2025 file are queued

#### Scenario: Restore again
- **WHEN** the same backup is restored a second time
- **THEN** 0 entries are restored

#### Scenario: Dateless tombstone (Review Focus 5)
- **WHEN** the backup has a deleted entry with no valid date
- **THEN** it is counted as damaged and no file other than meta or `paisaflow-entries-YYYY.json` is queued

#### Scenario: Restored text stays text (Review Focus 3, ADR-020)
- **WHEN** a restored category is named `<img src=x onerror=alert(1)>`
- **THEN** S9 shows that literal text and no image element

### Requirement: Delete my data confirmation
"Delete my data" SHALL open a dialog reading "Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first." (proposed) with an input labelled "Type DELETE to confirm". Confirm SHALL be enabled only when the trimmed input is exactly "DELETE" (case-sensitive, never translated). Cancel or Esc SHALL close it with nothing changed. (PRF-03, ADR-017, OP-M6-10; TC-M6-113; QA TC-M6-N11)

#### Scenario: Exact word needed (TC-M6-113, TC-M6-N11)
- **WHEN** the user types "delete", then "  DELETE "
- **THEN** Confirm is disabled, then enabled; Esc closes the dialog and nothing changes

### Requirement: Delete my data run
Confirm SHALL ask for the Google token within the tap, then stop sync and wait for any upload, delete every Drive app file, delete the local database, clear the device's account, and revoke the token (errors ignored). On success the user SHALL be signed out, toast "Your data was deleted" and see S1, with device language and theme kept. Buttons SHALL stay disabled; a double tap runs once. (PRF-03, ADR-017, ADR-006; TC-M6-019, TC-M6-114; QA TC-M6-P11)

#### Scenario: Full delete (TC-M6-019, TC-M6-114, TC-M6-P11)
- **WHEN** Drive holds meta, a 2025 file not on this device and a 2026 file, and the user confirms
- **THEN** all 3 Drive files are deleted, the local database is gone, the token is revoked, "Your data was deleted" is shown, the user is signed out on `#login`, and the device keeps `lang` en and `theme` light with no account

#### Scenario: Order of steps (TC-M6-019)
- **WHEN** the run starts
- **THEN** the token is requested before anything else, and the steps run token, stop sync, delete Drive, delete local, clear account, revoke

#### Scenario: Double tap (Review Focus 4)
- **WHEN** the user double-clicks Confirm
- **THEN** Drive's file list is requested once

### Requirement: Delete my data failures
No token or a Drive failure SHALL keep all local data, restart sync and toast "Could not delete your Google Drive copy. Check your connection and try again." (proposed). A local delete failure SHALL keep sync stopped, toast "Couldn't save. Try again." and offer **Try again**, which repeats only the local delete and then finishes the run. (ADR-017, D-30, G2; TC-M6-020, TC-M6-115; QA TC-M6-N12)

#### Scenario: Offline (TC-M6-020, TC-M6-115, TC-M6-N12)
- **WHEN** Drive cannot be reached and the user confirms
- **THEN** the toast "Could not delete your Google Drive copy. Check your connection and try again." is shown, local data and Drive files are unchanged, and a later edit is uploaded

#### Scenario: No token (Review Focus 1)
- **WHEN** the token request fails or returns nothing
- **THEN** the same toast is shown and sync is not stopped

#### Scenario: Local delete fails, then Try again
- **WHEN** the first local database delete fails
- **THEN** "Couldn't save. Try again." and **Try again** are shown; tapping it deletes the database and shows "Your data was deleted"

### Requirement: Language preference
S12 SHALL show "Language preference", "The whole app switches to the language you pick.", six cards in the order ml, en, hi, kn, ta, de with native and English names (never translated), and an "Active" pill with `aria-pressed` on the current one. Picking one SHALL save it to synced preferences, set the page language, re-render the app and toast "Language changed". The PDF/Excel note SHALL be shown. (LNG-01, LNG-02, LNG-03, ADR-019; TC-M6-117, TC-M6-206 manual; QA TC-M6-P14)

#### Scenario: Hindi on one device reaches another (TC-M6-117, TC-M6-P14)
- **WHEN** the user picks हिन्दी on device A
- **THEN** "भाषा बदली गई" is shown, the Hindi card is pressed, the page language is hi, and device B opening the same account shows hi

#### Scenario: Note text
- **WHEN** S12 is shown
- **THEN** it includes "PDF reports use English (German when German is picked), because PDF fonts can't show Indian scripts. Excel files follow the language you pick."

### Requirement: Settings text is safe
All user and restored text on S8–S12 SHALL be rendered as text, never as HTML, and every form SHALL submit without a native form post. (ADR-020)

#### Scenario: Hostile category name
- **WHEN** a category named `<img src=x onerror=alert(1)>` exists
- **THEN** S9 shows the literal name and no script runs
