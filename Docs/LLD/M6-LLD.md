# M6 Settings — Low-Level Design (LLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M6 LLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Files

| File | Exports |
|---|---|
| `src/domain/settings.ts` | `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta`, `BEHAV`, `CURRENCIES`, `validateFixed`, `validateCategory`, `validateType`, `splitTotal`, `canDeleteType`, `catLabel`, `cascadeType`, `cascadeCategory`, `buildSampleData` |
| `src/domain/backup.ts` | `buildBackup`, `backupFileName`, `parseBackup`, `restoreBackup`, `deleteMyData`, `DRIVE_FAIL` |
| `src/views/settings/Fixed.svelte` | Svelte 5 component, props `{ meta }` |
| `src/views/settings/Categories.svelte` | Svelte 5 component, props `{ meta }` |
| `src/views/settings/Types.svelte` | Svelte 5 component, props `{ meta }` |
| `src/views/settings/Prefs.svelte` | Svelte 5 component, props `{ meta }` (profile, preferences, Backup card, Delete dialog) |
| `src/views/settings/Lang.svelte` | Svelte 5 component, no props |

Routes (listed in `main.ts` `ROUTES`, rendered by `{:else if}` branches in `App.svelte`, M7): `#settings/details` → S2 edit mode (owner M1), `#settings/fixed` → S8, `#settings/categories` → S9, `#settings/types` → S10, `#settings/prefs` → S11, `#settings/lang` → S12. The sidebar group "Settings" expands when the hash starts with `#settings/` and highlights the matching item. There is no `#settings/users` route (FRD S11 Users & roles is superseded by ADR-001).

**Writes.** Every write goes through `store/local.ts`: `putRecord(listName, rec)` and `putEntry(rec)` (one call per changed entry). Both stamp `updatedAt = max(Date.now(), lastSeenUpdatedAt + 1)` and `deviceId` (DP §6.7), and queue the affected files in the outbox. "Delete" always means `putRecord(list, { ...rec, deleted: true })` (tombstone, DP §5.2). "Live" means `deleted !== true`.

## 2. Data shapes

### 2.1 Records (DP §5.3)

```js
// meta.fixed[]
{ id: "f-<uuid>", name: "House rent", catId: "c-rent", amount: 12000, day: 5,
  from: "2026-12", until: null, active: true,
  updatedAt: 1797177600000, deviceId: "d-7Qx", deleted: false }

// meta.categories[]   grp: "need" | "want" | "save" | null
{ id: "c-food", name: "Food", typeId: "t-exp", kind: "expense", grp: "need", pct: 18,
  color: "#F08C00", updatedAt: 0, deviceId: "seed", deleted: false }

// meta.types[]   kind: "expense" | "income" | "receivable" | "payable" | "saving"
{ id: "t-exp", name: "Expense", kind: "expense", color: "#1240E0",
  updatedAt: 0, deviceId: "seed", deleted: false }

// meta.prefs (single record)
{ lang: "ml", theme: "light", currency: "₹", miniSidebar: false, updatedAt: 1797177600000 }
```

### 2.2 Seeds (ADR-015, CAT-03, TYP-03)

All seeds have `updatedAt: 0`, `deviceId: "seed"`, `deleted: false`. Category ids are `c-` plus the mockup slug, except `c-sip` (DP §5.3). Colours, groups and % come from the mockup `seed()` and `DEFAULT_TYPES`.

| Type id | Name | kind | Colour |
|---|---|---|---|
| `t-exp` | Expense | expense | `#1240E0` |
| `t-inc` | Income | income | `#2F9E44` |
| `t-rcv` | To receive | receivable | `#7048E8` |
| `t-pay` | To pay | payable | `#E8590C` |
| `t-sav` | Saving | saving | `#087F5B` |

| Category id | Name | typeId | grp | pct | Colour |
|---|---|---|---|---|---|
| `c-rent` | Rent | t-exp | need | 0 | `#3B5BDB` |
| `c-loan-emi` | Loan EMI | t-exp | need | 0 | `#E03131` |
| `c-food` | Food | t-exp | need | 18 | `#F08C00` |
| `c-petrol` | Petrol | t-exp | need | 9 | `#0CA678` |
| `c-car-service` | Car service | t-exp | need | 6 | `#7048E8` |
| `c-mobile-recharge` | Mobile recharge | t-exp | need | 3 | `#5C7CFA` |
| `c-electricity` | Electricity | t-exp | need | 3 | `#1098AD` |
| `c-shopping` | Shopping | t-exp | want | 10 | `#D6336C` |
| `c-entertainment` | Entertainment | t-exp | want | 6 | `#E8590C` |
| `c-medical-misc` | Medical & misc | t-exp | want | 5 | `#12B886` |
| `c-emergency-fund` | Emergency fund | t-sav | save | 13 | `#2F9E44` |
| `c-sip` | Investments / SIP | t-sav | save | 27 | `#087F5B` |
| `c-salary` | Salary | t-inc | null | 0 | `#2F9E44` |
| `c-bonus-extra-income` | Bonus / extra income | t-inc | null | 0 | `#37B24D` |
| `c-hand-loan-given` | Hand loan given | t-rcv | null | 0 | `#7048E8` |
| `c-borrowed` | Borrowed | t-pay | null | 0 | `#F08C00` |

Seed split total (expense + saving) = 18+9+6+3+3+10+6+5+13+27 = **100**. Each category's `kind` equals its type's `kind`.

### 2.3 Backup file (ADR-016)

```js
{ app: "PaisaFlow", kind: "backup", schema: 1,
  exportedAt: "2026-12-13T10:20:00Z", sub: "1098…", email: "akhil@gmail.com",
  meta: { /* DP §5.3 shape, without sync */ },
  entries: [ /* every entry of every year, tombstones included (DP §5.4) */ ] }
```

### 2.4 Constants

```js
BEHAV = { expense: "Expense — money out", income: "Income — money in",
  receivable: "To receive — money you lent", payable: "To pay — money you borrowed",
  saving: "Saving — money set aside" }                 // FRD §9.3, order kept
CURRENCIES = ["₹", "$", "€", "AED", "£"]                // mockup; default "₹"
// LANGS is imported from i18n/translate.ts (M7-LLD); S12 shows the cards in FRD §9.6 order: ml, en, hi, kn, ta, de
```

## 3. Functions — `domain/settings.ts`

All functions are pure: no DOM, no storage.

### 3.1 `seedMeta() → { types, categories }`
Returns deep copies of `SEED_TYPES` and `SEED_CATEGORIES` (§2.2). M1 calls it once when it creates a new meta at onboarding. M6 never re-seeds an existing meta.

### 3.2 `validateFixed(form, categories) → { ok, rec } | { ok: false, msg }` (FRD §9.1)
```text
name   = trim(form.name)
amount = Math.round(Number(form.amount))
day    = clamp(int(form.day) || 1, 1, 31)
from   = form.from (YYYY-MM)    until = form.until || null
from not YYYY-MM (01-12) counts as missing (month is a text box in Firefox, desktop Safari)
if until and not YYYY-MM (01-12)        → not ok, no message; the view focuses Ends
if !name or !(amount > 0) or !from      → msg "Fill in name, amount and start month"
if until and until < from               → msg "End month is before the start month"
catId must be a live category with kind = expense, else first live expense category
return rec { name, catId, amount, day, from, until, active: !!form.active }
```
`YYYY-MM` strings compare correctly as strings. `until = from` is valid.

### 3.3 `validateCategory(form, categories, types, editId) → { ok, rec } | { ok: false, msg }` (FRD §9.2)
```text
name = trim(form.name); if !name → not ok (native "required", no toast)
dup  = live categories where lower(trim(c.name)) = lower(name) and c.id ≠ editId
if dup → msg "That category already exists"
ty   = live type form.typeId, else first live type
kind = ty.kind
grp  = kind ∈ {expense, saving} ? (form.grp ∈ {need,want,save} ? form.grp : "need") : null
pct  = kind ∈ {expense, saving} ? clamp(round(Number(form.pct) || 0), 0, 100) : 0
color = /^#[0-9A-Fa-f]{6}$/ ? form.color : "#1240E0"
return rec { name, typeId: ty.id, kind, grp, pct, color }
```

### 3.4 `validateType(form, types, editId) → { ok, rec } | { ok: false, msg }` (FRD §9.3)
```text
name = trim(form.name); if !name → not ok
dup  = live types where lower(trim(t.name)) = lower(name) and t.id ≠ editId
if dup → msg "That type already exists"
kind = form.kind ∈ keys(BEHAV) ? form.kind : "expense"
color as in 3.3
return rec { name, kind, color }
```

### 3.5 `splitTotal(categories) → int` (CAT-02)
Σ `pct` of live categories with `kind ∈ {expense, saving}`. The view shows "Split total X%", a green pill when X = 100 and a red pill otherwise.

### 3.6 `canDeleteType(typeId, types, categories) → { ok } | { ok: false, msg }`
```text
live = live types
n    = live categories with typeId = typeId
if n > 0          → msg "“<name>” · categories: <n> · change their type first"   (mockup, OP-M6-3)
if live.length < 2 → msg "Keep at least one type"
ok
```

### 3.7 `catLabel(catId, categories) → string` (CAT-05)
The category name if a live category with that id exists. Otherwise **"Uncategorised"** (translated). Every module uses it to show an entry or fixed expense whose category was deleted.

### 3.8 `cascadeType(type, categories, entries) → { cats, entries }` (ADR-015 point 6)
For each live category with `typeId = type.id` and `kind ≠ type.kind`, set `kind = type.kind`. For each live entry of such a category, or with `typeId = type.id`, set `kind = type.kind`. If the new kind is receivable or payable and `status` is null, set `status = "open"`. Return only the changed records. The caller saves them with `putRecord('categories', …)` / `putEntry(…)`.

### 3.9 `cascadeCategory(cat, entries) → entries[]`
For each live entry with `catId = cat.id` whose `typeId` or `kind` differs: set `typeId = cat.typeId`, `kind = cat.kind`, and set the loan `status` as in 3.8. Return the changed entries.

### 3.10 `buildSampleData(today, categories) → { entries, fixed }` (PRF-03)
Port of the mockup `sampleFor()` for one user: entries for the current and previous months in the seed categories (food, petrol, shopping, salary, one hand loan), plus two fixed expenses: "House rent" (`c-rent`) and "Car loan EMI" (`c-loan-emi`). Ids are random. The caller adds them and **never replaces** existing data. It only skips categories that are not live.

## 4. Functions — `domain/backup.ts`

### 4.1 `buildBackup(meta, entries, account, now) → string`
`JSON.stringify({ app: "PaisaFlow", kind: "backup", schema: 1, exportedAt: now.toISOString(), sub: account.sub, email: account.email, meta: omit(meta, "sync"), entries })`. Tombstones are included so that a restore also carries the deletions.

### 4.2 `backupFileName(date) → string`
`"PaisaFlow backup " + YYYY-MM-DD + ".json"`. Uses only letters, digits, spaces and hyphens (FRD §8.2).

### 4.3 `parseBackup(text, sub) → { ok, data, counts, skipped } | { ok: false, msg }`
```text
try obj = JSON.parse(text) catch → msg "This file is not a PaisaFlow backup"
require obj.app = "PaisaFlow", obj.kind = "backup", obj.schema = 1,
        obj.meta is object, obj.entries is array            else same msg
if obj.sub ≠ sub → msg "This backup belongs to a different Google account"
validRecord(r) = typeof r.id = "string" and r.id ≠ "" and Number.isFinite(r.updatedAt)
validEntry(e)  = validRecord(e) and (e.deleted or
                 (/^\d{4}-\d{2}-\d{2}$/.test(e.date) and Number.isInteger(e.amount) and e.amount > 0
                  and typeof e.catId = "string"))
keep valid records in meta.types/categories/fixed/budgets and entries; skipped += invalid
profile / prefs kept only if objects with finite updatedAt
counts = { entries: live valid entries, fixed, categories, types, budgets }
```
Text fields stay as strings. They are escaped on render like any user text (DP §13.2).

### 4.4 `restoreBackup(data, local, sync) → { entries: n, files: [...] }`
```text
files = [META_FILE]
await local.applyMerged(META_FILE, sync.mergeFile(local.fileSnapshot(META_FILE), { schema: 1, ...data.meta }))
n = 0
for each year y of data.entries (by date):
  f = entriesFile(y); list = data.entries with date in y
  n += count of live e in list where sync.mergeOne(local.getEntry(e.id), e) is e and differs from local.getEntry(e.id)
  await local.applyMerged(f, sync.mergeFile(local.fileSnapshot(f), { schema: 1, year: y, entries: list }))
  if any record of list won: files += f
for f in files: local.queue(f)                 // applyMerged does not queue
return { entries: n, files }
```
Records keep their own `updatedAt` and `deviceId`: M7 `applyMerged` never calls `stamp()`, otherwise an old backup would beat newer data on other devices. `mergeFile` / `mergeOne` are M7's pure DP §6.3 functions, and restore is idempotent (ADR-016).

### 4.5 `deleteMyData({ sync, auth, local, sub }) → { ok: true } | { ok: false, step, msg }` (ADR-017)
```text
tokenP = auth.ensureToken({ interactive: true })   // started synchronously in the tap, before any await
token = await tokenP                            // rejects or resolves null
  fail → return { ok:false, step:"token", msg: DRIVE_FAIL }      // nothing stopped or deleted
await sync.stop()                               // timers off; resolves after the run in flight settles (M7 stop(): Promise<void>)
try await sync.removeAll()                      // M7: list appDataFolder, DELETE each, 404 = ok
  fail → sync.start(); return { ok:false, step:"drive", msg: DRIVE_FAIL }
try await local.destroy(sub)                    // M7: close, deleteDatabase, onblocked wait ≤ 3 s
  fail → return { ok:false, step:"local", msg: M7 error }   // sync stays stopped, view offers Try again (step 5 only)
local.clearBootSub()                            // boot lang, theme kept (ADR-007)
try await auth.revoke(token) catch → ignore
return { ok: true }
DRIVE_FAIL = "Could not delete your Google Drive copy. Check your connection and try again."
```
On `{ ok: true }` the view clears in-memory state, shows "Your data was deleted" and routes to S1 Login. The device-level language and theme stay.

## 5. View elements and messages

Text in "quotes" is the exact English UI text from the FRD, DP or mockup. Text marked *(proposed)* is new and needs sign-off (OP-M6-9). All text is translated through `t()`.

### 5.1 S8 Fixed monthly — `views/settings/Fixed.svelte`

| Element | Rule | Message |
|---|---|---|
| Card header | "Fixed monthly expenses" + help "Rent, loan EMIs, subscriptions — added to the tracker on their day every month, and taken out first in the Budget Planner." | — |
| Row | Category icon; name; "Paused" pill if `!active`; `catLabel` · "day N" · from → until or "no end"; amount; "N% of salary" = round(amount ÷ salary × 100), 0 when salary = 0 (salary = M3 `budgetFor(current month).salary`); Edit, Delete | — |
| Total row | "Total every month": Σ amount of M3 `fixedFor(meta, current month)` · "N% of salary" (FIX-03, OP-M6-13) | — |
| Empty | No live fixed | "No fixed expenses yet." |
| Name | Text, required, placeholder "e.g. Car loan EMI" | — |
| Category | Select of live expense categories; default `c-rent` (FRD) | — |
| Amount / month | Number, min 1 | — |
| Day of month | Number 1–31, default 1 (FRD); out of range is clamped | — |
| Starts | Month, default current month | — |
| Ends (optional) | Month, empty allowed | — |
| Active | Checkbox "Active (untick to pause)", default checked (Pause / Resume) | — |
| Missing name, amount ≤ 0 or no start | `validateFixed` | "Fill in name, amount and start month" |
| Ends before Starts | `validateFixed` | "End month is before the start month" |
| Add | `putRecord('fixed', { id: "f-"+uuid, ...rec })`, then M4 `postDue()` | "Fixed expense added" |
| Save (edit) | Same id, new values, then M4 `postDue()`; entries already posted keep their old amount | "Fixed expense saved — future months use the new amount" |
| Resume (Active ticked again on save) | Same as Save; `postDue()` posts this month's entry if its day has passed and none exists | "Fixed expense saved — future months use the new amount" |
| After `postDue()`, n > 0 | — | "Saved · added to the tracker: <n>" (mockup) |
| Cancel | Leave edit mode | — |
| Delete | Confirm "Delete “<name>”? Entries already added stay in your history; no new ones will be added." → tombstone the definition only. Entries it already posted (`fixedId` set) are **kept unchanged** (FRD §9.1), and `postDue()` ignores tombstoned definitions. | "Fixed expense deleted" |
| Note | "Past months from the start date are filled in automatically. Deleting one auto entry in the tracker skips just that month." | — |

**Call to M4 after a save.** The add, save and resume handlers each run:
```text
await local.putRecord('fixed', rec)
n = await postDue(today)                   // M4 domain/fixed.ts §4.5 → Promise<number>; ids e-fix-<fixedId>-<YYYY-MM>
toast(base message); if n > 0: toast("Saved · added to the tracker: " + n)
```
`postDue` is deterministic: it posts only if an entry with that id does not already exist, so calling it again never creates a duplicate. Pausing (Active unticked) still calls it, and it posts nothing for inactive definitions.

### 5.2 S9 Categories — `views/settings/Categories.svelte`

| Element | Rule | Message |
|---|---|---|
| Header | "Categories" + "Split % = default share of flexible money (salary minus fixed costs)." + pill "Split total X%" (green if 100, red otherwise) | — |
| Filter chips | "All types" + one chip per live type "<name> · <count>" | — |
| Table | Name (colour dot), Type, Group (Need/Want/Save or "—"), Split % (expense/saving only, else "—"), Edit / Delete | — |
| Name | Text, required, placeholder "e.g. Gym membership" | — |
| Type | Select of live types, default `t-exp` | — |
| Group | Need / Want / Save, default Need; "None" only for non expense/saving types (OP-M6-5) | — |
| Split % | Number 0–100, step 1, default 0; hidden for non expense/saving | — |
| Colour | Colour input, default `#1240E0` | — |
| Duplicate name | `validateCategory` | "That category already exists" |
| Add | `putRecord('categories', { id: "c-"+uuid, ...rec })` | "Category added" |
| Save | `ensureYears(knownYears())`, then `local.putMany({ categories: [rec] }, cascadeCategory(...))`: one transaction | "Category saved" |
| Delete | Confirm "Delete category “<name>”?" + if used by entries or fixed: " Entries using it will show as “Uncategorised”." → tombstone. Budget weights for it are ignored by M3. | "Category deleted" |

### 5.3 S10 Types — `views/settings/Types.svelte`

| Element | Rule | Message |
|---|---|---|
| Header | "Types" + "Every category and entry has a type. These appear in the Type dropdowns. \"Works as\" tells the app how to count the money." + pill "N types" | — |
| Table | Type (colour dot), Works as (`BEHAV`), Categories (live count), Entries (local count), Edit / Delete | — |
| Type name | Text, required, placeholder "e.g. Refund, Gift received, Investment" | — |
| Works as | Select of the five `BEHAV` options, default Expense | — |
| Colour | Default `#1240E0` | — |
| Duplicate name | `validateType` | "That type already exists" |
| Add | `putRecord('types', { id: "t-"+uuid, ...rec })` | "Type added — pick it when you add a category" |
| Save | `ensureYears(knownYears())`, then `local.putMany({ types: [rec], categories: cats }, entries)` from `cascadeType`: one transaction | "Type saved" |
| Delete with categories | `canDeleteType` | "“<name>” · categories: <n> · change their type first" (mockup) |
| Delete last type | `canDeleteType` | "Keep at least one type" |
| Delete | Confirm "Delete type “<name>”?" → tombstone | "Type deleted" |
| Note | "A type that still has categories can't be deleted. Move those categories to another type first." | — |

### 5.4 S11 Preferences — `views/settings/Prefs.svelte`

| Element | Rule | Message |
|---|---|---|
| Profile card | Google photo (`profile.picture`), name, job, `phoneCc + phone`, email. Brand, email and phone are never translated. | — |
| Edit details | `go('#settings/details')` (M1 S2 edit mode, `renderDetails(root, { edit: true })`); returns to S11 | "Details saved" (M1) |
| Theme | Segmented Light / Dark → `prefs.theme`, applied at once | — |
| Currency symbol | Select `CURRENCIES` → `prefs.currency`; display only, no conversion | — |
| Compact sidebar | Toggle → `prefs.miniSidebar`; sidebar collapses to icons (≥ 900 px) | — |
| Load sample data | Visible only when there are no live entries and no live fixed (OP-M6-7); adds `buildSampleData` | "Sample data loaded into your account" |
| Backup: account | `profile.email` | — |
| Backup: last backup | Latest `lastSync` in the `device` store, relative time; none → *(proposed)* "Not backed up yet"; plus `sync.status()` chip | DP §6.6 chip texts |
| Backup: entries | Count of live entries in IndexedDB | — |
| Back up now | `sync.now({ interactive: true })` inside the tap | Chip: "Saving…" then "Saved to Google Drive · <time>", or "Offline: changes saved on this phone" / "Tap to back up to Google Drive" / "Backup failed, retrying" |
| Download a copy (JSON) | `sync.ensureYears(local.knownYears())` (best effort; `ok: false` → offline text), `buildBackup` with every entry incl. tombstones (`local.fileSnapshot(entriesFile(y)).entries` for each known year), save as `backupFileName(today)` | *(proposed)* "Backup file saved." ; offline: *(proposed)* "Backup file saved. Older years not on this device are missing." |
| Restore from file | File picker `.json`; `parseBackup` → confirm *(proposed)* "Add back anything missing from this backup of <date>? Newer changes are kept." → `restoreBackup` | *(proposed)* "Backup restored: <n> entries" ; errors "This file is not a PaisaFlow backup" / "This backup belongs to a different Google account" *(proposed)* |
| Delete my data | Opens dialog (5.5) | — |

### 5.5 Delete my data dialog

| Element | Rule | Message |
|---|---|---|
| Text | *(proposed)* "Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first." | — |
| Input | Label *(proposed)* "Type DELETE to confirm"; autofocus; `autocomplete="off"` | — |
| Confirm | Enabled only when `input.trim() === "DELETE"` (case-sensitive, word not translated); runs `deleteMyData` once; buttons disabled while it runs | — |
| Cancel / Esc | Close, nothing changed | — |
| Success | Clear memory, route to S1 | "Your data was deleted" |
| Local delete failure | Sync stays stopped; **Try again** repeats only the IndexedDB delete | M7 error toast |
| Drive or token failure | Local data kept, sync restarted | *(proposed)* "Could not delete your Google Drive copy. Check your connection and try again." |

### 5.6 S12 Language — `views/settings/Lang.svelte`

| Element | Rule | Message |
|---|---|---|
| Header | "Language preference" + "The whole app switches to the language you pick." | — |
| Cards | 6 cards from `LANGS`: native name + English name (never translated), "Active" pill and `aria-pressed` on the current one | — |
| Select | `prefs.lang = code`, `document.documentElement.lang = code`, device copy updated, full re-render (menus, labels, placeholders, messages, chart labels, Intl month and weekday names) | "Language changed" |
| Note | "PDF reports use English (German when German is picked), because PDF fonts can't show Indian scripts. Excel files follow the language you pick." | — |

## 6. Error handling

| Case | Handling |
|---|---|
| Validation error | Toast with the exact message; form keeps the typed values |
| IndexedDB write fails | "Couldn't save. Try again." (D-30); form values kept; no partial cascade (`local.putMany`: one transaction) |
| Edited record was deleted on another device meanwhile | Saving writes a newer live record, which wins (DP §6.3). Accepted. |
| Restore file too large to read (> 50 MB) or unreadable | "This file is not a PaisaFlow backup" |
| Restore: some records invalid | Skipped; count shown in the confirm text *(proposed)* "<k> damaged records will be skipped." |
| Back up now with token expired | Tap is a user gesture, so `ensureToken` may show Google's popup. If blocked, the chip shows "Tap to back up to Google Drive". |
| Delete my data: `onblocked` (another tab open) | Wait up to 3 s, then continue. The database is removed when the other tab closes. |
| Double tap on Confirm / Back up now | Button disabled until the promise settles |

## 7. Worked example

1. A new user onboards on phone A and laptop B on the same day while offline. Both run `seedMeta()`. Both have `c-food` with `updatedAt: 0, deviceId: "seed"`. After sync, the merge sees identical records, so there is one "Food".
2. On A, the user renames "Food" to "Groceries" (`updatedAt` = t1) and deletes "Car service" (tombstone at t2). B syncs: t1 > 0 and t2 > 0, so B shows "Groceries", and Car service is gone. Old entries in `c-car-service` show "Uncategorised".
3. Split total is now 100 − 6 = 94 → red pill "Split total 94%". The user raises Petrol to 15% → "Split total 100%" in green.
4. The user adds fixed "Car loan EMI" ₹9,500, day 7, from 2026-12, until 2026-11 → "End month is before the start month". They fix it to until 2029-10 → "Fixed expense added". Salary ₹50,000 → the row shows "19% of salary".
5. The user downloads `PaisaFlow backup 2026-12-13.json` and later runs Delete my data: types DELETE → Drive files deleted → IndexedDB deleted → token revoked → "Your data was deleted" → Login. They sign in again, onboard (seeds at `updatedAt` 0), then restore the file. "Groceries" (t1) beats the seed "Food" (0), the Car service tombstone comes back, and all entries return → "Backup restored: <n> entries".
