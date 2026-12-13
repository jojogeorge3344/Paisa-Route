# M6 Settings — Technical Design Document (TDD)

| Document | Version | Date | Status | Module |
|---|---|---|---|---|
| M6 TDD | 1.0 | 13 December 2026 | Draft for development | M6 Settings (screens S8–S12) |

## 1. Purpose

Settings is where the user shapes their own PaisaFlow: fixed monthly costs, their own categories and types, preferences, backup and language. This document fixes the module's scope, the requirements it covers, the technical decisions and the dependencies. Structure is in *M6-HLD*, functions in *M6-LLD* and tests in *M6-Test-Spec*.

Settings is a **collapsible sidebar group** (FRD §9). Opening any sub-page expands the group and highlights the item. The routes are `#settings/fixed`, `#settings/categories`, `#settings/types`, `#settings/prefs` and `#settings/lang`.

## 2. Scope

| In scope | Out of scope |
|---|---|
| **S8 Fixed monthly**: list with % of salary and monthly total; add, edit, pause/resume, delete (FIX-01, FIX-03) | Auto-posting fixed entries into the Tracker (M4, FR-20). M6 only triggers it after a save. |
| **S9 Categories**: list with type filter chips, split total pill, add, edit, delete (CAT-01, CAT-02, CAT-05) | Budget maths that use category % (M3) |
| **S10 Types**: list with category and entry counts, add, edit, delete (TYP-01, TYP-02) | S2 *Your details* form itself. M1 owns it; S11 opens it in edit mode. |
| Seed types and categories with fixed ids (CAT-03, TYP-03), used by M1 at onboarding | Creating the first meta at onboarding (M1) |
| **S11 Preferences**: profile card, Edit details, theme, currency, compact sidebar, Load sample data, **Backup card** (DP §8), **Delete my data** (DP §7.5, §13.3) | Sync engine, merge, Drive REST calls, status chip (M7) |
| **S12 Language**: 6 languages, "Language changed" (LNG-01…03) | Dictionary and `t()` (M7 i18n) |
| Settings sidebar group entries and routes | Sign out (M1, WF-07) |
| — | **Superseded** by ADR-001, so not designed: FRD S11 *Users & roles*, USR-01…03, CAT-04, TYP-04, FR-02, WF-06 step 4 |

## 3. Requirements covered

| ID | Summary | Priority | Status |
|---|---|---|---|
| FIX-01 | Add, edit, pause, delete fixed expenses: name, category, amount, day 1–31, start, optional end | Must | Active |
| FIX-02 | Fixed costs deducted first in the Budget Planner and auto-added on their day | Must | Active (M6 stores them; M3 and M4 use them) |
| FIX-03 | Total per month and % of salary | Must | Active |
| CAT-01 | Add, edit, delete categories: name, Type, group, default split %, colour | Must | Adapted: per-user (ADR-015) |
| CAT-02 | Split total, warn when not 100% | Must | Active |
| CAT-03 | 16 default categories | Must | Active: fixed seed ids (ADR-015) |
| CAT-04 | Only Admin changes categories | Must | **Superseded** (ADR-001, ADR-015) |
| CAT-05 | Deleting a category in use shows a clear warning; entries show "Uncategorised" | Should | Active |
| TYP-01 | Types list with Add, Edit, Delete | Must | Adapted: per-user (ADR-015) |
| TYP-02 | Name, colour, "Works as" behaviour | Must | Active |
| TYP-03 | Defaults: Expense, Income, To receive, To pay, Saving | Must | Active: `t-exp`… (ADR-015) |
| TYP-04 | Only Admin changes types | Must | **Superseded** |
| USR-01…03 | Users & roles | Must | **Superseded** (FRD S11 removed) |
| PRF-01 | Profile card; Edit details opens the onboarding form | Must | Active |
| PRF-02 | Currency symbol, theme, compact sidebar | Should | Active |
| PRF-03 | Load sample data; delete my data with confirmation | Could | Adapted: DP §13.3 flow (ADR-017) |
| DP §8 | Backup card: account, last backup, entry count, Back up now, Download JSON, Restore from file | — | Added (ADR-016) |
| LNG-01 | Six languages | Must | Active |
| LNG-02 | Whole app switches instantly | Must | Active (with M7 i18n) |
| LNG-03 | Choice saved and restored on every device | Must | Adapted: `meta.prefs.lang` synced via Drive |
| WF-06 | Settings changes: steps 1–3 | — | Adapted: step 1 "all users" becomes "all of this user's devices"; step 4 superseded |
| ONB-09 | Edit details from Preferences | Must | Active (with M1) |
| NFR-02, NFR-03 | Responsive, accessible forms | — | Active |

## 4. Key technical decisions

| Decision | ADR |
|---|---|
| Categories and types are per-user records in `meta`. Seeds have fixed ids and `updatedAt: 0`. Delete is a tombstone. Unique names among live records. Edits cascade to local entries. | **ADR-015** |
| Backup card: Back up now = `sync.now({interactive: true})`. Download a single JSON file with all years. Restore merges the file with the DP §6.3 rule, rejects other accounts' files and skips invalid records. | **ADR-016** |
| Delete my data: typed DELETE, then stop sync, then token, then Drive delete. Stop on failure. Then IndexedDB, then revoke, then Login. | **ADR-017** |
| Pure, testable logic in `domain/settings.js` (seeds, validators, cascades, sample data) and `domain/backup.js` (backup file, restore, delete runner with injected dependencies). Views only render and call these. | ADR-003, DP §10 |
| Views never call Drive. Backup and delete go through `store/sync.js` and `auth/google.js`. | DP §10, ADR-001 |
| All writes go through `store/local.js` (stamps `updatedAt` and `deviceId`, queues the outbox) | ADR-002 |

## 5. Dependencies

| Depends on | For |
|---|---|
| M7 `store/local.js` | `getMeta()`, `putRecord(list, rec)`, `putEntry(rec)` (these stamp `updatedAt`/`deviceId`), `getEntry(id)`, `knownYears()`, `fileSnapshot(name)`, plus `applyMerged(name, file)` and `queue(name)`: `applyMerged` **does not re-stamp**, so restore keeps each record's `updatedAt` (DP §8); `destroy(sub)` and `clearBootSub()` for Delete my data |
| M7 `store/sync.js` | `now({interactive})` (Back up now), `status()` (DP §6.6 chip text), `ensureYears(local.knownYears())` (all years), `stop()` / `start()`, `removeAll()` (delete every file in `appDataFolder`), and the exported pure `mergeFile` / `mergeOne` (DP §6.3) used by restore |
| M7 i18n, `ui/components.js` | `t()`, toast, confirm dialog, segmented control, colour input, chips, pills |
| M1 `auth/google.js` | `ensureToken({ interactive })`, `revoke(token)`, current `sub` and email |
| M1 `views/onboarding.js` | Route `#settings/details` (`renderDetails(root, { edit: true })`): S2 in edit mode, "Edit your details", "Save details", Cancel, toast "Details saved" |
| M1 onboarding | Calls `seedMeta()` from this module to create the first types and categories |
| M3 `domain/budget.js` | `budgetFor()` and `fixedFor()` for % of salary and the monthly fixed total on S8 |
| M4 `domain/fixed.js` | `postDue(today) → Promise<number>` (M4-LLD §4.5) after a fixed expense is added, saved or resumed, so a cost whose day has already passed this month appears at once. Returns the number of entries added. |
| M2 | Reuses `buildSampleData()` for the Dashboard empty state |

## 6. Risks and open points

| # | Item | Proposed handling |
|---|---|---|
| OP-M6-1 | DP §5.3 and M3 fix only `t-exp`, `c-food`, `c-rent`, `c-sip`, `c-salary`. The other seed ids (`t-inc`, `t-rcv`, `t-pay`, `t-sav`, `c-loan-emi`, …) are chosen here (M6-LLD §2.2). | Treat the M6-LLD table as the contract. M1 must create exactly these. |
| OP-M6-2 | Category delete: FRD says entries show "Uncategorised", the mockup says "Deleted". | Follow the FRD. |
| OP-M6-3 | Type delete while categories use it: the FRD is silent. The mockup blocks it with toast `“<name>” · categories: <n> · change their type first`. | Keep the block and the mockup text, which is not from the FRD. Confirm with the business owner. |
| OP-M6-4 | Fixed form defaults: FRD says category Rent and day 1, the mockup says Loan EMI and day 5. | Follow the FRD: `c-rent`, day 1. |
| OP-M6-5 | Category Group: FRD makes it required for Expense and Saving; the mockup also offers "None". | "None" is offered only when the type works as Income, To receive or To pay. Expense and Saving must pick Need, Want or Save. |
| OP-M6-6 | Cascades (ADR-015 point 6) rewrite only entries in IndexedDB. Older, undownloaded year files keep the old `kind`/`typeId`. | Call `sync.ensureYears(local.knownYears())` before a cascading save when online. Otherwise accept and re-apply the cascade when a year is loaded. Long-term option: derive `kind` at read time. |
| OP-M6-7 | Load sample data: DP Q1 suggests only on the empty state, PRF-03 puts it in Preferences. | Show the button on S11 only while the account has no live entries and no fixed expenses. It **adds** data and never replaces it. |
| OP-M6-8 | Mockup extras not in the FRD: theme "Match device", "Budget alert at %", mockup prefs key `cur`. | Light/dark only (FRD §9.5). Budget alert out of scope. Keys follow DP §5.3 (`currency`, `miniSidebar`). Currency options from the mockup: ₹, $, €, AED, £. |
| OP-M6-9 | Backup card, restore and delete-flow texts are not in the FRD or DP. | Use the **proposed** texts in M6-LLD §5 and add them to the 6-language dictionary. Not final wording. |
| OP-M6-10 | After Delete my data, another device that is still signed in uploads its copy again (DP §6.7). | Dialog text and `delete-account.html` tell the user to sign out on other devices first. |
| OP-M6-11 | Deleting a category used by an active fixed expense: the FRD is silent. | Allow it with a warning in the confirm text. The fixed expense keeps posting with the old `catId`, shown as "Uncategorised". |
| OP-M6-12 | Restoring a backup from another Google account | Rejected (ADR-016). |
| OP-M6-13 | FIX-03 "total per month": the mockup sums every active fixed expense, ignoring the start and end months. | Use M3 `fixedFor(meta, current month)` so S8 and S5 always show the same total. |
| OP-M6-14 | `domain/settings.js` and `domain/backup.js` are not named in DP §10. | Add them under `domain/*`, which keeps views free of logic. |
| OP-M6-15 | S8 calls M4 `postDue()` after add, save or resume (coordinator decision). The mockup shows `Saved · added to the tracker: <n>` when that posts entries; the FRD has no message. | Keep the mockup toast as proposed text. |
| OP-M6-16 | During Delete my data, a second open tab keeps its own sync timers and can re-upload to the emptied Drive. | Confirmed: M7-LLD §4.1 `open()` sets `onversionchange` → `close()` and emits `versionchange`; `sync` calls `stop()` (TC-M7-039). |
| R-M6-1 | Delete my data cannot be undone and needs a network connection | Typed confirmation; Drive deleted before local (ADR-017) |
