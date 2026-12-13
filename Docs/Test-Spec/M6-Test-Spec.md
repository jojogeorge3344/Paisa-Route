# M6 Settings — Test Specification (test-first)

| Document | Version | Date | Status |
|---|---|---|---|
| M6 Test Spec | 1.0 | 13 December 2026 | Draft for development |

Write each unit test before the function it covers.
- **Unit tests** call `domain/settings.js` and `domain/backup.js` with in-memory data: no DOM, no IndexedDB, no network.
- **Integration tests** use a fake `store/local.js`, a mock Drive behind `store/sync.js`, a fake `auth/google.js` and M4's real `postDue()` (DP §15.2).
- **Manual tests** run on a real Android phone (TWA) and desktop Chrome (DP §15.3).

## 1. Unit tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M6-001 | TYP-03, CAT-03, ADR-015 | `seedMeta()`, called twice | Types exactly `t-exp`, `t-inc`, `t-rcv`, `t-pay`, `t-sav` (Expense, Income, To receive, To pay, Saving); 16 categories with the M6-LLD §2.2 ids incl. `c-rent`, `c-food`, `c-sip`, `c-salary`; every category `kind` = its type's `kind`; all `updatedAt: 0`, `deviceId: "seed"`; both calls deep-equal |
| TC-M6-002 | CAT-02, CAT-03 | `splitTotal(seed categories)`; then with `c-car-service` tombstoned | 100; then 94 |
| TC-M6-003 | FIX-01, FRD §9.1 | `validateFixed` with (a) name "" (b) amount 0 (c) from empty, others valid | Each → "Fill in name, amount and start month" |
| TC-M6-004 | FRD §9.1 | from "2026-12", until "2026-11"; then until "2026-12"; then until empty | "End month is before the start month"; ok with `until` "2026-12"; ok with `until` `null` |
| TC-M6-005 | FRD §9.1 | name "  Car EMI  ", amount "9500.6", day 45; then day "" | ok: name "Car EMI", amount 9501, day 31; then day 1 (FRD default) |
| TC-M6-006 | CAT-01, FRD §9.2, ADR-015 | Live "Food"; (a) add "  food " (b) edit `c-food` keeping "Food" (c) add "Gym" that exists only as a tombstone | (a) "That category already exists" (b) ok, self excluded (c) ok, tombstones ignored |
| TC-M6-007 | FRD §9.2, OP-M6-5 | (a) type `t-exp`, grp "", pct 140 (b) type `t-inc`, grp "want", pct 20 (c) pct "-5", colour "red" | (a) grp "need", pct 100 (b) grp `null`, pct 0, kind "income" (c) pct 0, colour "#1240E0" |
| TC-M6-008 | TYP-01, TYP-02, FRD §9.3 | Live "Expense"; add "EXPENSE"; add "Refund" with kind "foo" | "That type already exists"; "Refund" ok with kind "expense" |
| TC-M6-009 | FRD §9.3 | One live type + one tombstoned type, no categories; `canDeleteType` on the live one | "Keep at least one type" |
| TC-M6-010 | OP-M6-3 | Delete `t-exp` while 10 live categories use it | "“Expense” · categories: 10 · change their type first" |
| TC-M6-011 | CAT-05, FRD §9.2 | `catLabel` for a tombstoned id, a missing id and a live id | "Uncategorised", "Uncategorised", the category name |
| TC-M6-012 | ADR-015 | User type `t-9c1d` changed from expense to payable; 1 category, 2 local entries with `status: null` | `cascadeType` returns the category and both entries with `kind: "payable"`, `status: "open"`; unrelated records untouched |
| TC-M6-013 | ADR-015 | User category `c-2b9e` moved from `t-exp` to `t-inc` | `cascadeCategory` sets `typeId: "t-inc"`, `kind: "income"` on its entries only |
| TC-M6-014 | ADR-015, DP §6.3 | Local `c-food` tombstone at t = 5; remote seed `c-food` at `updatedAt: 0`; M7 `merge` | Tombstone kept: a deleted seed is never brought back |
| TC-M6-015 | ADR-016 | `buildBackup(meta, entries, account, now)`, then `parseBackup(text, sameSub)`; `backupFileName(2026-12-13)` | Round trip ok, same records, tombstones included, no `sync` key; name "PaisaFlow backup 2026-12-13.json" |
| TC-M6-016 | ADR-016 | `parseBackup("not json")`; valid JSON with `app: "Other"` | Both → "This file is not a PaisaFlow backup" |
| TC-M6-017 | ADR-016, OP-M6-12 | Valid backup with a different `sub` | "This backup belongs to a different Google account" |
| TC-M6-018 | ADR-016 | Backup with 3 entries: one valid, one `amount: -5`, one without `id` | ok; 1 entry kept; skipped = 2 |
| TC-M6-019 | ADR-017 | `deleteMyData` with fakes that all succeed; then again with `auth.revoke` throwing | Call order: `auth.ensureToken` (started before any await), `sync.stop`, `sync.removeAll`, `local.destroy(sub)`, `local.clearBootSub`, `auth.revoke`; ok in both runs |
| TC-M6-020 | ADR-017 | (a) `auth.ensureToken` rejects (b) `sync.removeAll` throws (c) `local.destroy` throws | (a) `step: "token"`, `sync.stop` and all deletes not called (b) `step: "drive"`, message "Could not delete your Google Drive copy. Check your connection and try again.", no local delete, no revoke, `sync.start` called (c) `step: "local"`, `sync.start` **not** called |

## 2. Integration tests (fake local store, mock Drive)

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M6-101 | FIX-01, FIX-02 | Today 2026-12-13. Add fixed "House rent" `c-rent` ₹12,000, day 5, from 2026-12 | `meta.fixed` has the record; `postDue()` called once; entry `e-fix-<id>-2026-12` dated 2026-12-05 exists; toasts "Fixed expense added" and "Saved · added to the tracker: 1"; outbox has meta + `paisaflow-entries-2026.json` |
| TC-M6-102 | FIX-01, FIX-02 | Today 2026-12-13. Add fixed "Gym" ₹1,500, day 5, from 2026-12 with Active unticked → no entry. Then edit it, tick Active, Save (resume). | Resume calls `postDue()`; entry `e-fix-<id>-2026-12` dated 2026-12-05 appears at once; toasts "Fixed expense saved — future months use the new amount" and "Saved · added to the tracker: 1" |
| TC-M6-103 | WF-06, FRD §9.1 | Edit "House rent" amount from 12,000 to 13,000 after Dec was posted | Dec entry still 12,000; S5 for 2027-01 shows fixed 13,000; `postDue()` adds nothing (n = 0, no "added" toast) |
| TC-M6-104 | FRD §9.1 | Delete "House rent" (confirm) | Definition tombstoned; Dec entry `e-fix-…-2026-12` **still live and unchanged**; Jan 2027 is never posted; toast "Fixed expense deleted" |
| TC-M6-105 | FIX-03, OP-M6-13 | Salary 50,000 (M3); fixed 12,000 active, 9,500 active from 2027-01, 3,000 paused | Total every month = 12,000 · "24% of salary"; the 12,000 row shows "24% of salary" |
| TC-M6-106 | CAT-05 | Delete `c-shopping` used by 4 entries | Confirm text includes " Entries using it will show as “Uncategorised”."; after confirm, the 4 entries show "Uncategorised" in Tracker and Reports; toast "Category deleted"; M3 ignores its weight |
| TC-M6-107 | CAT-01, TYP-01, WF-06 | Add type "Refund" (Works as Income); add category "Gym" (Expense, Want, 5%, `#123456`) | Toast "Type added — pick it when you add a category"; S9 Type select lists "Refund". "Gym" saved as `c-<uuid>` with kind expense; pill "Split total 105%" in red; toast "Category added" |
| TC-M6-108 | ADR-015, DP §6.3 | Device A renames "Food" to "Groceries"; device B (seeds only) syncs | B shows "Groceries"; only one record `c-food` |
| TC-M6-109 | ADR-015 | Devices A and B both onboard offline, then both sync | Exactly 5 types and 16 categories on both (no duplicates) |
| TC-M6-110 | DP §8, ADR-016 | Back up now with outbox not empty | `sync.now({interactive: true})` called; chip "Saving…" then "Saved to Google Drive · <time>"; last backup updated |
| TC-M6-111 | ADR-016 | Download a copy; mock Drive has 2025 and 2026 files, only 2026 cached | `sync.ensureYears(local.knownYears())` called; the file has entries of both years |
| TC-M6-112 | ADR-016 | Backup holds entry X (amount 500, t1); local X edited to 700 at t2 > t1; backup also holds Y, which local lacks | After restore: X = 700 (newer kept), Y added; outbox has meta and Y's year file; toast "Backup restored: 1 entries"; Y stored with the file's `updatedAt` and `deviceId` (not restamped); restoring again changes nothing |
| TC-M6-113 | ADR-017, DP §13.3, §15.2 | Delete my data: type "delete" | Confirm disabled; type "DELETE" → enabled |
| TC-M6-114 | ADR-017, DP §15.2 | Mock Drive has meta, entries-2025 (written by another device), entries-2026; run Delete | All 3 Drive files deleted; IndexedDB `paisaflow-<sub>` gone; token revoked; toast "Your data was deleted"; route S1; device language and theme kept |
| TC-M6-115 | ADR-017 | Network off; run Delete | Error toast; local data intact; Drive files intact; sync timers running again |
| TC-M6-116 | PRF-03, OP-M6-7 | Empty account → Load sample data | Entries and 2 fixed added; toast "Sample data loaded into your account"; button hidden afterwards |
| TC-M6-117 | LNG-02, LNG-03 | Select Hindi on S12 on device A; B syncs | A re-renders in Hindi with toast "Language changed" (translated); `prefs.lang` "hi"; B opens in Hindi |
| TC-M6-118 | PRF-02 | Theme Dark, currency "$", compact sidebar on | `prefs` updated with a new `updatedAt`; amounts show "$"; sidebar shows icons only |
| TC-M6-119 | FR-20, FRD §9.1 | After TC-M6-102, delete the Dec Gym entry in the Tracker (tombstone), then Save the Gym definition again | `postDue()` posts nothing (n = 0): same deterministic id, tombstone not re-posted; no duplicate |

## 3. Manual tests

| ID | Req | Preconditions / input | Expected result |
|---|---|---|---|
| TC-M6-201 | FRD §9 | Open each Settings item from the sidebar | Group expands; item highlighted; no Users & roles item |
| TC-M6-202 | PRF-01, ONB-09 | S11 → Edit details → change job → Save details | Returns to S11 with the new job; toast "Details saved" |
| TC-M6-203 | NFR-02 | 360 px phone, each Settings page | Form under the list; tables scroll sideways; inputs don't zoom on iOS |
| TC-M6-204 | NFR-03 | Keyboard only through S9 and the Delete dialog | All controls reachable; focus visible; Esc closes the dialog |
| TC-M6-205 | ADR-016 | Android TWA: Download a copy, then Restore from file | File appears in Downloads; restore picker opens it |
| TC-M6-206 | LNG-01 | Switch through all 6 languages, dark mode | All Settings labels and messages translated; native language names unchanged |
| TC-M6-207 | ADR-017 | Real Google account: run Delete my data, then check Drive › Manage apps | PaisaFlow hidden data is 0 bytes; signing in again starts onboarding |
