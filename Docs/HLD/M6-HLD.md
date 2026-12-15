# M6 Settings — High-Level Design (HLD)

| Document | Version | Date | Status |
|---|---|---|---|
| M6 HLD | 1.0 | 13 December 2026 | Draft for development |

## 1. Context

```mermaid
flowchart LR
  U(["User"]) --> NAV["Sidebar group Settings<br/>(collapsible)"]
  NAV --> V["views/settings/*.js<br/>S8 S9 S10 S11 S12"]
  V --> DS["domain/settings.ts<br/>seeds, validators, cascades"]
  V --> DB["domain/backup.ts<br/>backup file, restore, delete runner"]
  V --> L["store/local.ts (M7)"]
  DS --> L
  DB --> L
  DB --> SY["store/sync.ts (M7)"]
  DB --> A["auth/google.ts (M1)"]
  SY --> DRV[("Drive "Paisa Route" folder")]
  L --> IDB[("IndexedDB paisaflow-sub")]
  V --> M1["M1 S2 form<br/>edit mode"]
  V --> M3["M3 budgetFor, fixedFor"]
  V --> M4["M4 postDue"]
```

## 2. Components

| Component | Responsibility |
|---|---|
| `views/settings/Fixed.svelte` | S8: fixed list with Paused pill, % of salary, monthly total; add/edit form; delete confirm; calls M4 `postDue()` after add, save or resume |
| `views/settings/Categories.svelte` | S9: type filter chips, table, split total pill, add/edit form, delete confirm with "Uncategorised" warning |
| `views/settings/Types.svelte` | S10: table with Works as, category and entry counts; add/edit form; delete rules |
| `views/settings/Prefs.svelte` | S11: profile card and Edit details, theme, currency, compact sidebar, Load sample data, Backup card, Delete my data dialog |
| `views/settings/Lang.svelte` | S12: six language cards, active pill, PDF font note |
| `domain/settings.ts` | Pure functions: `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta`, `validateFixed`, `validateCategory`, `validateType`, `splitTotal`, `canDeleteType`, `catLabel`, `cascadeType`, `cascadeCategory`, `buildSampleData` |
| `domain/backup.ts` | `buildBackup`, `backupFileName`, `parseBackup`, `restoreBackup`, `deleteMyData(deps)` |
| `store/local.ts`, `store/sync.ts` (M7) | Storage, merge, Drive access (never called from views for Drive) |
| `auth/google.ts` (M1) | Token for Back up now and Delete my data; revoke |

## 3. Data used

| Data | Location | Read / write |
|---|---|---|
| Fixed expenses | `meta.fixed[]` `{ id, name, catId, amount, day, from, until, active, … }` | R/W (S8) |
| Categories | `meta.categories[]` `{ id, name, typeId, kind, grp, pct, color, … }` | R/W (S9) |
| Types | `meta.types[]` `{ id, name, kind, color, … }` | R/W (S10) |
| Profile | `meta.profile` | R (S11 card). M1 writes it via Edit details |
| Preferences | `meta.prefs` `{ lang, theme, currency, miniSidebar, updatedAt }` | R/W (S11, S12) |
| Budgets | `meta.budgets[]` | R (% of salary via M3); W in restore only |
| Entries | `entries` store, all years | R (counts, "in use"), W (cascades, sample data, restore) |
| Device info | `device` store: `sub`, last sync per file | R (Backup card) |
| Backup file | User's device, `PaisaFlow backup YYYY-MM-DD.json` | W (download), R (restore) |

## 4. Main flows

### 4.1 Add or edit a fixed expense (WF-06 step 2)

```mermaid
sequenceDiagram
  actor U as User
  participant V as Fixed.svelte
  participant D as domain/settings.ts
  participant L as store/local.ts
  participant F as domain/fixed.ts (M4)
  U->>V: submit Add fixed expense form
  V->>D: validateFixed(form)
  alt invalid
    D-->>V: error message
    V-->>U: toast "Fill in name, amount and start month" or end-month error
  else valid
    V->>L: putRecord(fixed, rec)
    V->>F: postDue(today)
    F-->>V: n entries added
    V-->>U: toast "Fixed expense added" and list re-rendered
  end
```

### 4.2 Edit or delete a category (WF-06 step 1, CAT-05)

```mermaid
sequenceDiagram
  actor U as User
  participant V as Categories.svelte
  participant D as domain/settings.ts
  participant L as store/local.ts
  U->>V: Save category (type changed)
  V->>D: validateCategory(form, categories, types, editId)
  D-->>V: ok, rec
  V->>D: cascadeCategory(rec, entries)
  D-->>V: changed entries
  V->>L: putRecord(categories, rec) and putEntry(e) per changed entry
  V-->>U: toast "Category saved"
  U->>V: Delete category in use
  V-->>U: confirm with Uncategorised warning
  U->>V: Confirm
  V->>L: putRecord(categories, rec with deleted true)
  V-->>U: toast "Category deleted"
```

### 4.3 Backup card (ADR-016)

```mermaid
sequenceDiagram
  actor U as User
  participant V as Prefs.svelte
  participant B as domain/backup.ts
  participant S as store/sync.ts
  participant L as store/local.ts
  U->>V: Back up now
  V->>S: now(interactive true)
  S-->>V: status chip text
  U->>V: Download a copy (JSON)
  V->>S: ensureYears(knownYears()) best effort
  V->>B: buildBackup(meta, entries, account)
  B-->>V: JSON text and file name
  V-->>U: file saved, toast
  U->>V: Restore from file
  V->>B: parseBackup(text, sub)
  B-->>V: ok with counts, or error
  V-->>U: confirm merge
  V->>B: restoreBackup(parsed, local, sync)
  B->>L: applyMerged per file (no restamp), queue changed files
  V-->>U: toast with restored count
```

### 4.4 Delete my data (ADR-017)

```mermaid
sequenceDiagram
  actor U as User
  participant V as Prefs.svelte
  participant B as domain/backup.ts
  participant S as store/sync.ts
  participant A as auth/google.ts
  participant L as store/local.ts
  U->>V: Delete my data, types DELETE, Confirm
  V->>B: deleteMyData(deps)
  B->>A: ensureToken(interactive) in the tap
  B->>S: stop()
  B->>S: removeAll()
  alt Drive delete failed
    B->>S: start()
    B-->>V: error, local data kept
  else ok
    B->>L: destroy(sub), clearBootSub()
    B->>A: revoke(token)
    B-->>V: done
    V-->>U: toast "Your data was deleted", open Login
  end
```

### 4.5 Language and preferences (WF-06 step 3)

Selecting a language card or a theme writes `meta.prefs` (new `updatedAt`), applies it at once (`document.documentElement.lang`, theme class), re-renders the whole app and, for language, shows "Language changed". The device-level copy used by the Login page is also updated (M1/M7). Other devices pick the change up on their next pull (LNG-03).

## 5. States

| Screen | State | UI |
|---|---|---|
| S8 | No fixed expenses | "No fixed expenses yet." |
| S8 | Editing | Form title "Edit fixed expense", buttons Save + Cancel |
| S8 | Paused item | "Paused" pill; not in total; not auto-posted |
| S9 | Split total = 100 | Green pill "Split total 100%" |
| S9 | Split total ≠ 100 | Red pill "Split total X%" (CAT-02 warning) |
| S9 / S10 | Editing | Form title "Edit category" / "Edit type", Cancel shown |
| S10 | Only one live type | Delete shows "Keep at least one type" |
| S11 | Empty account | "Load sample data" button visible (OP-M6-7) |
| S11 Backup | Synced / Saving / Offline / Token needed / Failed | DP §6.6 chip texts |
| S11 Delete dialog | Text ≠ `DELETE` | Confirm disabled |
| S11 Delete dialog | Running | Buttons disabled, spinner; no second run |
| S12 | Active language | "Active" pill, `aria-pressed="true"` |

## 6. Non-functional

| NFR | How |
|---|---|
| NFR-01 performance | Counts and split total are O(categories + entries); cascades write in one IndexedDB transaction |
| NFR-02 responsive | Table and form side by side ≥ 900 px (c8 + c4 grid), stacked below; tables scroll sideways; inputs 16 px |
| NFR-03 accessibility | Every input has a label; icon buttons have `aria-label` "Edit <name>" / "Delete <name>"; toasts in `aria-live`; delete dialog focuses the text box, Esc cancels |
| Security | All names HTML-escaped on render (DP §13.2); restore file validated, invalid records skipped (ADR-016); colour values must match `#RRGGBB` |
| LNG-02 | All labels and messages via `t()`; language names shown in their own script and never translated (`data-nt`) |
| Data safety | Delete order prevents silent restore (ADR-017); restore never overwrites newer data (ADR-016) |
