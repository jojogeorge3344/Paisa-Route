# M6 Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Build Settings S8–S12 (fixed monthly, categories, types, preferences with backup / restore / delete my data, language) plus the seed lists M1 needs, exactly as `Docs/LLD/M6-LLD.md` specifies.

**Architecture:** All rules live in two pure modules, `src/domain/settings.ts` (seeds, validators, cascades, sample data) and `src/domain/backup.ts` (backup file, restore, delete runner with injected `local` / `sync` / `auth`). Five Svelte 5 views under `src/views/settings/` only render, read input and call those functions plus M7 `store/local.ts` / `store/sync.ts`, M3 `budgetFor`/`fixedFor` and M4 `postDue`. Every write goes through `store/local.ts`; restore alone uses `applyMerged` + `queue` so records keep their own `updatedAt`.

**Tech Stack:** Svelte 5 runes + strict TypeScript (ADR-024), Vitest + Playwright (ADR-022), `fake-indexeddb` (ADR-022: added by M7 when `store/local.ts` landed; if it is not in `package.json`, Task 6 adds it as a devDependency). No new runtime libraries: backup is plain `JSON` + `Blob` (ADR-016).

**Spec:** `Docs/LLD/M6-LLD.md` · `Docs/Test-Spec/M6-Test-Spec.md` · `Docs/Testcase/MD/M6-Settings-Testcases.md` · `Docs/TDD/M6-TDD.md` · open points OP-M6-1…16 (`Docs/TDD/PaisaFlow-Overall-TDD.md` §9) · ADR-015, 016, 017, 018, 019, 020, 022, 024.

**Depends on (Overall LLD §7, verbatim):**

| Provider | Function | M6 use | Status at M6 build time |
|---|---|---|---|
| M1 `auth/google.ts` | `ensureToken({interactive})` | Delete my data step 2 | **Dependency, flagged.** M7 `sync.ts` (built first) already calls it (L3, M7-LLD §6.6). Task 7 Step 0 checks; if missing, stop and report. M6 does not write it. |
| M1 `auth/google.ts` | `signIn()`, `signOut()`, `revoke()`, `authState()` | `revoke()` only | **Task 7 adds `revoke()`** as M1-LLD §3.1 defines it ("Used only by M6 *Delete my data*"): no earlier module needs it, and M6 cannot be verified without it. M1 owns the file and builds on it. M6 needs no `signIn`/`signOut` (M6-TDD §2). |
| M3 `domain/budget.ts` | `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` | S8 "% of salary", "Total every month" | Built (M3) |
| M4 `domain/fixed.ts` | `postDue(today) → Promise<number>` | S8 after add / save / resume | Built (M4) |
| M7 `store/local.ts` | `getMeta`, `putProfile`, `putPrefs`, `putRecord(list, rec)`, `putEntry`, `deleteEntry`, `moveEntry`; `entriesBetween(from, to)`, `entriesInYear(y)`, `getEntry(id)`; `knownYears()`, `dataVersion()`; `getBoot`, `setBoot`, `clearBootSub`, `open`, `destroy`; plus `fileSnapshot`, `applyMerged`, `queue`, `getDevice` (M7-LLD §1) | all views, restore, delete | Built (M7) |
| M7 `store/sync.ts` | `restore()`, `start()`, `stop()`, `now({interactive})`; `ensureYears(years)`; `removeAll()`; `mergeFile`, `applyMerged` (local); plus `mergeOne`, `canon`, `status`, `chipText` (M7-LLD §1) | Backup card, restore, delete | Built (M7) |
| M7 `i18n/translate.ts` | `t`, `money`, `ymLabel`, `dLabel`, `LANGS` (+ `setLang`, `relTime`, M7-LLD §7.2) | all views | Built (M7) |
| M7 `ui/*.svelte` | `esc`, `toast`, `confirmDialog`, `emptyState`, `pill`, `syncChip` (+ `setTheme`) | all views | Built (M7) |

**Provides:** `SEED_TYPES`, `SEED_CATEGORIES`, `seedMeta()` (M1 new account, M7 `SEED_IDS` test); `catLabel` (all modules); `buildSampleData` (M2 empty state); `deleteMyData()` (M6 view).

## Global Constraints

- L1: `views/settings/*` call only `domain/*`, `store/local.ts`, `store/sync.ts` (via its exported API), `i18n`, `ui`; never `store/drive.ts` or `fetch`.
- L2: `domain/settings.ts` and `domain/backup.ts` are pure (data in, data out); `restoreBackup` / `deleteMyData` get `local`, `sync`, `auth` injected.
- L4: every write is `local.putRecord(list, rec)`, `local.putEntry(rec)` or `local.putPrefs(patch)`; restore uses `local.applyMerged` then `local.queue(file)` (no restamp, ADR-016).
- L5: all visible text through `t()`; user text rendered with `{value}` (escaped), never `{@html}` (ADR-020); texts with values use `{name}`-style keys filled by `t(key, vars)` (M7-LLD §7.2).
- L6: money is whole rupees: `Math.round(Number(x))`; months `YYYY-MM`, dates `YYYY-MM-DD`, local time.
- Delete = tombstone `putRecord(list, { ...rec, deleted: true })`; "live" = `deleted !== true`.
- Ids: seeds `t-exp t-inc t-rcv t-pay t-sav`, `c-rent c-loan-emi c-food c-petrol c-car-service c-mobile-recharge c-electricity c-shopping c-entertainment c-medical-misc c-emergency-fund c-sip c-salary c-bonus-extra-income c-hand-loan-given c-borrowed`, all `updatedAt: 0`, `deviceId: "seed"`; user `t-<uuid>`, `c-<uuid>`, `f-<uuid>` via `crypto.randomUUID()`.
- Delete my data order (ADR-017, M6-LLD §4.5): `ensureToken({interactive:true})` started before any `await` → `sync.stop()` → `sync.removeAll()` → `local.destroy(sub)` → `local.clearBootSub()` → `auth.revoke(token)` (errors ignored). The LLD and TC-M6-019 put `clearBootSub` before `revoke`; ADR-017 lists them the other way round. The module LLD wins (AGENT.md precedence).
- Typed confirm: Confirm enabled only when `input.trim() === "DELETE"` (case-sensitive, never translated).
- Constants come from `src/config.ts` (`META_FILE`, `entriesFile`, `SEED_IDS`, …); never re-typed.
- Test clock: today = 2026-12-13 (`vi.setSystemTime(new Date(2026, 11, 13, 10))`, Playwright `page.clock.setFixedTime(new Date('2026-12-13T10:00:00'))`).
- Tests: Vitest beside code `src/**/<file>.test.ts`; Playwright `tests/e2e/M6-<screen>.spec.ts`; Google and Drive faked with `page.route` (pattern of `tests/e2e/login.spec.ts`) — never real Google.
- New user-facing strings get a dictionary row in all 6 languages (ml, en, hi, kn, ta, de). Proposed texts (OP-M6-9) are used as written in M6-LLD §5.

## Review Focus

1. **`ensureToken` resolves `null` instead of rejecting.** M1-LLD §3.1 types it `Promise<string | null>`. TC-M6-020(a) only covers rejection. A `null` token must also stop at `step: "token"`, before `sync.stop` → test in **Task 7**.
2. **A cascade misses entries in years that are not on this device (OP-M6-6).** A type or category save must call `sync.ensureYears(local.knownYears())` before it computes `cascadeType` / `cascadeCategory`. A 2025 entry that is only on Drive must get the new `kind` → e2e test in **Task 11** (the Categories save in Task 10 uses the same call).
3. **Hostile or malformed backup files.** Cases: `meta.categories` is not an array, `amount: "500"` (a string), `updatedAt: "5"`, `date: "2026-13-45"`, and a category named `<img src=x onerror=alert(1)>`. Records are skipped and counted, and nothing crashes. User text renders as text → unit tests in **Task 5**, render test in **Task 13**.
4. **Double tap.** Two quick taps on Confirm (Delete) or Back up now must start one run (M6-LLD §6). Nothing in the Test-Spec covers this → **Task 14** (Delete: Drive `list` called once), **Task 13** (Back up now: `now` called once).
5. **Restore writes a bad year file.** A backup tombstone with no valid `date` passes `validEntry` (`e.deleted` short-circuits). Restore must never write or queue a name other than `META_FILE` / `paisaflow-entries-YYYY.json` → test in **Task 6** (expected outcome pending Resolved Decision 1).

## File Structure

| File | Create / Modify | Responsibility | LLD |
|---|---|---|---|
| `src/domain/settings.ts` (+ `.test.ts`) | Create | Seeds, `BEHAV`, `CURRENCIES`, validators, `splitTotal`, `canDeleteType`, `catLabel`, cascades, `buildSampleData` | §2.2, §2.4, §3 |
| `src/domain/backup.ts` (+ `.test.ts`) | Create | `buildBackup`, `backupFileName`, `parseBackup`, `restoreBackup`, `deleteMyData`, `DRIVE_FAIL` | §2.3, §4 |
| `src/auth/google.ts`, `src/auth/gis.d.ts`, `src/auth/google.test.ts` | Modify | Add `revoke()` (M1-LLD §3.1) and the GIS `revoke` declaration | Overall §7 |
| `src/views/settings/Fixed.svelte` | Create | S8 | §5.1 |
| `src/views/settings/Categories.svelte` | Create | S9 | §5.2 |
| `src/views/settings/Types.svelte` | Create | S10 | §5.3 |
| `src/views/settings/Prefs.svelte` | Create | S11 profile, prefs, sample data, Backup card, Delete dialog | §5.4, §5.5 |
| `src/views/settings/Lang.svelte` | Create | S12 | §5.6 |
| `src/App.svelte` | Modify | Add the five `#settings/*` entries to M7's `VIEWS` map (M7-LLD §3.4) | §1 |
| `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts` | Modify / Create | M6 rows in 6 languages; test that each M6 key has all 6 | §5, OP-M6-9 |
| `tests/e2e/m6-harness.ts` | Create | Fake GIS + userinfo + in-memory Drive, fixed clock, signed-in seeded account | — |
| `tests/e2e/M6-lang.spec.ts`, `M6-fixed.spec.ts`, `M6-categories.spec.ts`, `M6-types.spec.ts`, `M6-prefs.spec.ts`, `M6-backup.spec.ts`, `M6-delete.spec.ts` | Create | Journeys per screen | §5 |
| `Docs/LLD/M6-LLD.md` | Modify | §3.2 signature `validateFixed(form, categories)` (Task 2) | §3.2 |

## Tasks

### Task 1: Seeds, constants, split total, category label

**Covers:** LLD §2.2, §2.4, §3.1, §3.5, §3.7 · TC-M6-001, 002, 011 · CAT-02, CAT-03, CAT-05, TYP-03 · OP-M6-1, OP-M6-2 · ADR-015
**Files:** Create `src/domain/settings.ts`, `src/domain/settings.test.ts`
**Interfaces:** Record types: use the ones M7 exports (`grep -nE "export (interface|type) (Meta|Entry|Category)" src/store/*.ts`). If M7 exports none, declare and export `Kind`, `TypeRec`, `Category`, `Fixed`, `Entry`, `Meta` here from Overall LLD §4.2.
Produces:
```ts
export const SEED_TYPES: readonly TypeRec[];
export const SEED_CATEGORIES: readonly Category[];
export function seedMeta(): { types: TypeRec[]; categories: Category[] };
export const BEHAV: Record<Kind, string>;           // order expense, income, receivable, payable, saving
export const CURRENCIES: readonly ['₹', '$', '€', 'AED', '£'];
export function splitTotal(categories: Category[]): number;
export function catLabel(catId: string, categories: Category[]): string;  // imports only t() from i18n/translate.ts
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M6-001 seedMeta: fixed ids, kinds match types, stable', () => {
  const a = seedMeta(), b = seedMeta();
  expect(a.types.map(t => [t.id, t.name])).toEqual([['t-exp','Expense'],['t-inc','Income'],['t-rcv','To receive'],['t-pay','To pay'],['t-sav','Saving']]);
  expect(a.categories).toHaveLength(16);
  expect(a.categories.map(c => c.id)).toEqual(expect.arrayContaining(['c-rent','c-food','c-sip','c-salary']));
  for (const c of a.categories) expect(c.kind).toBe(a.types.find(t => t.id === c.typeId)!.kind);
  expect([...a.types, ...a.categories].every(r => r.updatedAt === 0 && r.deviceId === 'seed' && r.deleted === false)).toBe(true);
  expect(b).toEqual(a); a.types[0].name = 'x'; expect(seedMeta().types[0].name).toBe('Expense'); // deep copy
});
it('seed ids equal M7 SEED_IDS', () => expect(new Set([...SEED_TYPES, ...SEED_CATEGORIES].map(r => r.id))).toEqual(SEED_IDS));
it('TC-M6-002 splitTotal 100, then 94 with c-car-service tombstoned', ...);   // 100 → 94
it('TC-M6-011 catLabel', ...);   // tombstoned id → 'Uncategorised', missing id → 'Uncategorised', 'c-food' → 'Food'
```
Also assert the whole §2.2 table: each category's `[id, name, typeId, grp, pct, color]` and each type's colour.
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/settings.test.ts` → "Failed to resolve import ./settings.ts".
- [ ] **Step 3: Implement** the constants by copying M6-LLD §2.2 and §2.4 exactly. `seedMeta` returns `structuredClone`. `splitTotal` sums `pct` over live categories with `kind` `expense` or `saving`. `catLabel` returns the live category's name, otherwise `t('Uncategorised')`.
- [ ] **Step 4: Run, expect PASS** — same command, 4 passed.
- [ ] **Step 4b (D-27):** replace M4's inline `t('Uncategorised')` (`grep -rn "t('Uncategorised')" src/views src/domain`) with `catLabel(catId, categories)`; rerun `npx vitest run` and `npx playwright test M4` → PASS. Add the changed files to this task's commit.
- [ ] **Step 5: Commit** — `git add src/domain/settings.ts src/domain/settings.test.ts` · `git commit -m "M6: seeds, BEHAV, CURRENCIES, splitTotal, catLabel"`

### Task 2: Fixed expense validator

**Covers:** LLD §3.2 · TC-M6-003, 004, 005 · QA TC-M6-N01, N02, P03 · FIX-01, FRD §9.1 · OP-M6-4
**Files:** Modify `src/domain/settings.ts`, `src/domain/settings.test.ts`, `Docs/LLD/M6-LLD.md` (§3.2 heading only)
**Interfaces:** The catId rule needs the category list, which the LLD signature `validateFixed(form)` leaves out. Add it and update the §3.2 heading in the same commit (AGENT.md: a contract change updates the LLD).
```ts
export interface FixedForm { name: string; catId: string; amount: string | number; day: string | number; from: string; until: string; active: boolean }
export type Result<R> = { ok: true; rec: R } | { ok: false; msg?: string };
export function validateFixed(form: FixedForm, categories: Category[]): Result<Pick<Fixed, 'name'|'catId'|'amount'|'day'|'from'|'until'|'active'>>;
```
- [ ] **Step 1: Write the failing test**
```ts
const ok: FixedForm = { name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: '', active: true };
it.each([{ name: '' }, { amount: 0 }, { from: '' }])('TC-M6-003 / N01 %o → required message', (p) =>
  expect(validateFixed({ ...ok, ...p }, cats)).toEqual({ ok: false, msg: 'Fill in name, amount and start month' }));
it('TC-M6-004 / N02 until before from', () => {
  expect(validateFixed({ ...ok, until: '2026-11' }, cats)).toEqual({ ok: false, msg: 'End month is before the start month' });
  expect(validateFixed({ ...ok, until: '2026-12' }, cats)).toMatchObject({ ok: true, rec: { until: '2026-12' } });
  expect(validateFixed({ ...ok, until: '' }, cats)).toMatchObject({ ok: true, rec: { until: null } });
});
it('TC-M6-005 / P03 clean-up', () => {
  expect(validateFixed({ ...ok, name: '  Car EMI  ', amount: '9500.6', day: 45 }, cats)).toMatchObject({ ok: true, rec: { name: 'Car EMI', amount: 9501, day: 31 } });
  expect(validateFixed({ ...ok, day: '' }, cats)).toMatchObject({ rec: { day: 1 } });
});
it('catId not a live expense category → first live expense category', ...);  // 'c-salary' → 'c-rent'; tombstoned 'c-rent' → 'c-loan-emi'
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/settings.test.ts` → "validateFixed is not a function" (or not exported).
- [ ] **Step 3: Implement** `validateFixed(form, categories)` in `src/domain/settings.ts` following M6-LLD §3.2 line by line.
- [ ] **Step 4: Run, expect PASS** — all settings tests green.
- [ ] **Step 5: Commit** — `git add src/domain/settings.ts src/domain/settings.test.ts Docs/LLD/M6-LLD.md` · `git commit -m "M6: validateFixed"`

### Task 3: Category and type validators, type delete guard

**Covers:** LLD §3.3, §3.4, §3.6 · TC-M6-006, 007, 008, 009, 010 · QA TC-M6-N04, P06, N05, N06, N07, N08 · CAT-01, TYP-01, TYP-02 · OP-M6-3, OP-M6-5 · ADR-015 points 5, 8
**Files:** Modify `src/domain/settings.ts`, `src/domain/settings.test.ts`
**Interfaces:**
```ts
export interface CategoryForm { name: string; typeId: string; grp: string; pct: string | number; color: string }
export interface TypeForm { name: string; kind: string; color: string }
export function validateCategory(form: CategoryForm, categories: Category[], types: TypeRec[], editId?: string): Result<Pick<Category, 'name'|'typeId'|'kind'|'grp'|'pct'|'color'>>;
export function validateType(form: TypeForm, types: TypeRec[], editId?: string): Result<Pick<TypeRec, 'name'|'kind'|'color'>>;
export function canDeleteType(typeId: string, types: TypeRec[], categories: Category[]): { ok: true } | { ok: false; msg: string; vars?: Record<string, string | number> };
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M6-006 / N04 / P06 duplicate category', () => {
  expect(validateCategory({ ...f, name: '  food ' }, cats, types)).toEqual({ ok: false, msg: 'That category already exists' });
  expect(validateCategory({ ...f, name: 'Food' }, cats, types, 'c-food').ok).toBe(true);
  expect(validateCategory({ ...f, name: 'Gym' }, [...cats, gymTombstone], types).ok).toBe(true);
  expect(validateCategory({ ...f, name: '   ' }, cats, types)).toEqual({ ok: false });            // native required, no msg
});
it('TC-M6-007 / N05 grp, pct, colour', ...);  // (a) t-exp, grp '', pct 140 → grp 'need', pct 100 (b) t-inc, 'want', 20 → grp null, pct 0, kind 'income' (c) pct '-5', color 'red' → pct 0, color '#1240E0'
it('TC-M6-008 / N06 type', ...);   // 'EXPENSE' → 'That type already exists'; 'Refund' kind 'foo' → ok, kind 'expense'
it('TC-M6-009 / N07 last live type', ...);   // one live + one tombstoned type, no categories → msg 'Keep at least one type'
it('TC-M6-010 / N08 type in use', () =>
  expect(canDeleteType('t-exp', seed.types, seed.categories)).toEqual({ ok: false, msg: '“{name}” · categories: {n} · change their type first', vars: { name: 'Expense', n: 10 } }));
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/settings.test.ts` → missing exports.
- [ ] **Step 3: Implement** the three functions in `src/domain/settings.ts` per M6-LLD §3.3, §3.4 and §3.6. One shared `liveDup(list, name, editId)` handles the trimmed, case-insensitive name check over live records. `canDeleteType` returns the key plus `vars`, and the view shows `toast(t(msg, vars))`.
- [ ] **Step 4: Run, expect PASS** — all green.
- [ ] **Step 5: Commit** — `git add src/domain/settings.ts src/domain/settings.test.ts` · `git commit -m "M6: category and type validators, canDeleteType"`

### Task 4: Cascades and seed merge behaviour

**Covers:** LLD §3.8, §3.9, §7 steps 1–2 · TC-M6-012, 013, 014, 108, 109 (as unit tests against M7's real merge) · ADR-015 points 4, 6 · ADR-018
**Files:** Modify `src/domain/settings.ts`, `src/domain/settings.test.ts`
**Interfaces:** Consumes `mergeOne(a, b)` and `mergeFile(local, remote)` from `src/store/sync.ts` (tests only).
```ts
export function cascadeType(type: TypeRec, categories: Category[], entries: Entry[]): { cats: Category[]; entries: Entry[] };
export function cascadeCategory(cat: Category, entries: Entry[]): Entry[];
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M6-012 cascadeType expense → payable', () => {
  const r = cascadeType({ ...t9c1d, kind: 'payable' }, [cat2b9e, ...seed.categories], [e1, e2, unrelated]);
  expect(r.cats).toEqual([{ ...cat2b9e, kind: 'payable' }]);
  expect(r.entries).toEqual([{ ...e1, kind: 'payable', status: 'open' }, { ...e2, kind: 'payable', status: 'open' }]);
});
it('TC-M6-013 cascadeCategory t-exp → t-inc', ...);  // only its entries: typeId 't-inc', kind 'income'; tombstoned entries untouched
it('TC-M6-014 seed tombstone beats re-seed', () =>
  expect(mergeOne({ ...food, deleted: true, updatedAt: 5, deviceId: 'd-a' }, food)).toMatchObject({ deleted: true }));
it('TC-M6-108 rename beats seed', ...);   // mergeFile: A has c-food 'Groceries' updatedAt 7; B seeds → one c-food named 'Groceries'
it('TC-M6-109 two offline onboardings → 5 types, 16 categories', ...);  // mergeFile({schema:1,...seedMeta()}, {schema:1,...seedMeta()})
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/settings.test.ts` → `cascadeType` not exported (014/108/109 pass already; they pin M7 behaviour M6 relies on).
- [ ] **Step 3: Implement** both cascades per M6-LLD §3.8 and §3.9. They return only the records that changed, as new objects (no mutation). Loan kinds with `status == null` get `'open'`.
- [ ] **Step 4: Run, expect PASS** — all green.
- [ ] **Step 5: Commit** — `git add src/domain/settings.ts src/domain/settings.test.ts` · `git commit -m "M6: cascadeType, cascadeCategory"`

### Task 5: Backup file — build, name, parse

**Covers:** LLD §2.3, §4.1, §4.2, §4.3, §6 (damaged records) · TC-M6-015, 016, 017, 018 · QA TC-M6-N09, N10 · ADR-016 · OP-M6-12 · Review Focus 3
**Files:** Create `src/domain/backup.ts`, `src/domain/backup.test.ts`
**Interfaces:**
```ts
export interface BackupData { meta: Omit<Meta, 'sync'>; entries: Entry[]; exportedAt: string }
export function buildBackup(meta: Meta, entries: Entry[], account: { sub: string; email: string }, now: Date): string;
export function backupFileName(date: Date): string;
export function parseBackup(text: string, sub: string):
  | { ok: true; data: BackupData; counts: { entries: number; fixed: number; categories: number; types: number; budgets: number }; skipped: number }
  | { ok: false; msg: string };
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M6-015 round trip', () => {
  const text = buildBackup({ ...meta, sync: { lastWriter: 'd', writtenAt: 1 } }, [live, tomb], { sub: '1', email: 'a@b.c' }, new Date('2026-12-13T10:20:00Z'));
  expect(JSON.parse(text)).toMatchObject({ app: 'PaisaFlow', kind: 'backup', schema: 1, exportedAt: '2026-12-13T10:20:00.000Z', sub: '1' });
  expect(JSON.parse(text).meta).not.toHaveProperty('sync');
  const r = parseBackup(text, '1'); expect(r.ok && r.data.entries).toEqual([live, tomb]);
  expect(backupFileName(new Date(2026, 11, 13))).toBe('PaisaFlow backup 2026-12-13.json');
});
it('TC-M6-016 / N09 not a backup', ...);   // 'not json' and {app:'Other',...} → { ok:false, msg:'This file is not a PaisaFlow backup' }
it('TC-M6-017 / N10 other account', ...);  // sub '2' → 'This backup belongs to a different Google account'
it('TC-M6-018 damaged entries skipped', ...);   // 3 entries (valid, amount -5, no id) → 1 kept, skipped 2
it('RF3 malformed fields', ...);  // meta.categories: 'x' → treated as []; amount '500', updatedAt '5', date '2026-13-45' → skipped; name '<img src=x onerror=alert(1)>' kept as the same string
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/backup.test.ts` → cannot resolve `./backup.ts`.
- [ ] **Step 3: Implement** in `src/domain/backup.ts` per M6-LLD §4.1 to §4.3. A list that is not an array counts as `[]`. `date` must match the regex and also be a real date (`new Date(y, m-1, d)` round-trips).
- [ ] **Step 4: Run, expect PASS** — `npx vitest run src/domain/backup.test.ts` green.
- [ ] **Step 5: Commit** — `git add src/domain/backup.ts src/domain/backup.test.ts` · `git commit -m "M6: buildBackup, backupFileName, parseBackup"`

### Task 6: Restore from file (merge, no restamp)

**Covers:** LLD §4.4 · TC-M6-112 · QA TC-M6-P10 · ADR-016 point 3–4, ADR-018 · Review Focus 5
**Files:** Modify `src/domain/backup.ts`; Create `src/domain/backup.restore.test.ts` (integration: real `store/local.ts` on `fake-indexeddb`, real `sync.mergeFile`/`mergeOne`). Modify `package.json` only if `fake-indexeddb` is missing.
**Interfaces:**
```ts
type RestoreLocal = Pick<typeof import('../store/local.ts'), 'applyMerged' | 'fileSnapshot' | 'getEntry' | 'queue'>;
type RestoreSync  = Pick<typeof import('../store/sync.ts'), 'mergeFile' | 'mergeOne' | 'canon'>;
export function restoreBackup(data: BackupData, local: RestoreLocal, sync: RestoreSync): Promise<{ entries: number; files: string[] }>;
```
- [ ] **Step 1: Write the failing test** (`import 'fake-indexeddb/auto'`, `await local.open('1')`)
```ts
it('TC-M6-112 / P10 newer local kept, missing added, not restamped, idempotent', async () => {
  // local X amount 700 at t2; backup X amount 500 at t1 < t2, plus Y (2025-03-01, updatedAt 111, deviceId 'd-old')
  const r = await restoreBackup(data, local, sync);
  expect(r).toEqual({ entries: 1, files: ['paisaflow-meta.json', 'paisaflow-entries-2025.json'] });
  expect(local.getEntry('X')!.amount).toBe(700);
  expect(local.getEntry('Y')).toMatchObject({ updatedAt: 111, deviceId: 'd-old' });
  expect(await local.outboxFiles()).toEqual(expect.arrayContaining(['paisaflow-meta.json', 'paisaflow-entries-2025.json']));
  expect((await restoreBackup(data, local, sync)).entries).toBe(0);
});
it('RF5 never queues a non-year file', ...);  // backup tombstone with no date → no queued name matching /undefined|NaN/ (D-29: counted as skipped)
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/backup.restore.test.ts` → `restoreBackup` not exported.
- [ ] **Step 3: Implement** `restoreBackup` per M6-LLD §4.4. An entry counts when `mergeOne(cur, e) === e && (!cur || canon(cur) !== canon(e))`. Group by `e.date.slice(0, 4)`. `queue` each file that won after `applyMerged`.
- [ ] **Step 4: Run, expect PASS** — green.
- [ ] **Step 5: Commit** — `git add src/domain/backup.ts src/domain/backup.restore.test.ts` (+ `package.json package-lock.json` if changed) · `git commit -m "M6: restoreBackup by merge"`

### Task 7: `revoke()` and Delete my data runner

**Covers:** LLD §4.5 · TC-M6-019, 020 · ADR-017, ADR-006 · Overall §7 (`revoke()`) · Review Focus 1
**Files:** Modify `src/auth/google.ts`, `src/auth/gis.d.ts`, `src/auth/google.test.ts`, `src/domain/backup.ts`, `src/domain/backup.test.ts`
**Interfaces:**
Consumes (Overall §7): `ensureToken({interactive})`, `revoke()`, `stop()`, `start()`, `removeAll()`, `destroy`, `clearBootSub`.
```ts
// src/auth/google.ts (M1-LLD §3.1): google.accounts.oauth2.revoke(token) if a token exists, then drop the token
export function revoke(): Promise<void>;
// src/domain/backup.ts
export const DRIVE_FAIL = 'Could not delete your Google Drive copy. Check your connection and try again.';
export interface DeleteDeps {
  sync: { stop(): Promise<void> | void; start(): void; removeAll(): Promise<void> };
  auth: { ensureToken(o: { interactive: boolean }): Promise<string | null>; revoke(token: string): Promise<void> };  // real zero-arg revoke() is assignable
  local: { destroy(sub: string): Promise<void>; clearBootSub(): void };
  sub: string;
}
export function deleteMyData(d: DeleteDeps): Promise<{ ok: true } | { ok: false; step: 'token' | 'drive' | 'local'; msg: string }>;
```
- [ ] **Step 0: Precondition** — `grep -n "export async function ensureToken" src/auth/google.ts`. If there is no match, stop and report to the lead: M6 depends on it and does not write it.
- [ ] **Step 1: Write the failing test**
```ts
// google.test.ts
it('revoke() calls GIS revoke with the in-memory token', ...);   // vi.stubGlobal('google', {...revoke: vi.fn((t, cb) => cb())}); after signIn → revoke called with 't'
// backup.test.ts
it('TC-M6-019 order, revoke failure ignored', async () => {
  const log: string[] = []; const d = fakes(log);
  const p = deleteMyData(d); expect(log).toEqual(['ensureToken']);     // started before any await
  expect(await p).toEqual({ ok: true });
  expect(log).toEqual(['ensureToken', 'stop', 'removeAll', 'destroy:1', 'clearBootSub', 'revoke:tok']);
  expect(await deleteMyData(fakes([], { revoke: 'throw' }))).toEqual({ ok: true });
});
it('TC-M6-020 (a) token rejects (b) removeAll throws (c) destroy throws', ...);
  // (a) {ok:false, step:'token', msg:DRIVE_FAIL}; stop/removeAll/destroy not called
  // (b) step 'drive', msg DRIVE_FAIL; destroy, revoke not called; start called
  // (c) step 'local', msg = the error's message; start NOT called
it('RF1 ensureToken resolves null → step token, nothing stopped', ...);
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/auth/google.test.ts src/domain/backup.test.ts` → `revoke` / `deleteMyData` not exported.
- [ ] **Step 3: Implement** `revoke()` in `src/auth/google.ts`, plus `revoke(token: string, done: () => void): void` in `gis.d.ts`, and remove `revoke` from the file's phase-1 `shortcut:` comment. Then `deleteMyData` in `src/domain/backup.ts`, following the M6-LLD §4.5 pseudocode. Treat a `null` token as a failure.
- [ ] **Step 4: Run, expect PASS** — both files green.
- [ ] **Step 5: Commit** — `git add src/auth/google.ts src/auth/gis.d.ts src/auth/google.test.ts src/domain/backup.ts src/domain/backup.test.ts` · `git commit -m "M6: auth revoke() and deleteMyData (ADR-017 order)"`

### Task 8: E2E harness, routes, dictionary check, S12 Language

**Covers:** LLD §1 (routes), §5.6 · TC-M6-117 · QA TC-M6-P14 · LNG-01…03 · ADR-019
**Files:** Create `tests/e2e/m6-harness.ts`, `tests/e2e/M6-lang.spec.ts`, `src/views/settings/Lang.svelte`, `src/i18n/dict.m6.test.ts`; Modify `src/App.svelte` (`VIEWS['settings/lang']`), `src/i18n/dict.ts`
**Interfaces:**
```ts
// tests/e2e/m6-harness.ts
export interface FakeDrive { files: Map<string, { name: string; json: unknown }>; calls: string[] }   // shared across contexts
export function fakeDrive(): FakeDrive;
export async function signedIn(page: Page, drive: FakeDrive, opts?: { meta?: Partial<Meta>; entries?: Entry[]; lang?: string }): Promise<void>;
```
`signedIn` routes `https://accounts.google.com/gsi/client` (a fake GIS that records `revoke`), `https://www.googleapis.com/oauth2/v3/userinfo` (`sub: '1'`), and the five Drive calls of M7-LLD §5 to `drive`. It sets the fixed clock and opens `/`. Then, in `page.evaluate`, it does `await import('/src/store/local.ts')`, `open('1')`, `applyMerged(META_FILE, …)` with `seedMeta()`, an onboarded profile (`monthlyIncome: 50000`), prefs and `b-2026-12` (salary 50000), plus `opts.entries`, then `setBoot({ sub: '1', lang, theme: 'light' })`, then reloads.
Consumes `LANGS`, `setLang(code)`, `getLang()`, `t` (M7).
- [ ] **Step 1: Write the failing test**
```ts
// dict.m6.test.ts — M6_TEXTS grows in every later view task
const M6_TEXTS = ['Language preference', 'The whole app switches to the language you pick.', 'Language changed', 'Active',
  'PDF reports use English (German when German is picked), because PDF fonts can\'t show Indian scripts. Excel files follow the language you pick.'];
it.each(M6_TEXTS)('dict has 6 languages for %s', (k) => expect(rowFor(k)?.every(s => s.trim() !== '')).toBe(true));
// M6-lang.spec.ts
test('TC-M6-117 / P14 Hindi on A re-renders and reaches B', async ({ browser }) => {
  const drive = fakeDrive(); const a = await browser.newPage(); await signedIn(a, drive); await a.goto('/#settings/lang');
  await a.getByRole('button', { name: /हिन्दी/ }).click();
  await expect(a.getByText('भाषा बदली गई')).toBeVisible();
  await expect(a.getByRole('button', { name: /हिन्दी/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(a.locator('html')).toHaveAttribute('lang', 'hi');
  await expect.poll(() => drive.files.size).toBeGreaterThan(0);          // pushed after debounce
  const b = await browser.newPage(); await signedIn(b, drive); await expect(b.locator('html')).toHaveAttribute('lang', 'hi');
});
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/i18n/dict.m6.test.ts` (missing rows) and `npx playwright test tests/e2e/M6-lang.spec.ts` (no `#settings/lang` view).
- [ ] **Step 3: Implement** `Lang.svelte`: six cards from `LANGS` in the order given, native and English names inside `data-nt`, an "Active" pill plus `aria-pressed` on `getLang()`, and `onclick={() => setLang(code)}`. M7 `setLang` already writes prefs and boot, sets `<html lang>`, re-renders and shows the "Language changed" toast, so the view does none of that. Add the `VIEWS` entry and the dictionary rows (use mockup rows where they exist).
- [ ] **Step 4: Run, expect PASS** — both commands green on both Playwright projects.
- [ ] **Step 5: Commit** — `git add tests/e2e/m6-harness.ts tests/e2e/M6-lang.spec.ts src/views/settings/Lang.svelte src/i18n/dict.m6.test.ts src/i18n/dict.ts src/App.svelte` · `git commit -m "M6: S12 Language, e2e harness"`

### Task 9: S8 Fixed monthly

**Covers:** LLD §5.1 · TC-M6-101, 102, 103, 104, 105, 119 · QA TC-M6-P01, P02, P03, P04, N01, N02, N03 · FIX-01…03, FR-20, WF-06 · OP-M6-4, OP-M6-13, OP-M6-15 · ADR-012
**Files:** Create `src/views/settings/Fixed.svelte`, `tests/e2e/M6-fixed.spec.ts`; Modify `src/App.svelte`, `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts`
**Interfaces:** Consumes `validateFixed`, `catLabel` (M6); `budgetFor(meta, entries, ym)`, `fixedFor(meta, ym)` (M3); `postDue(today) → Promise<number>` (M4); `getMeta`, `putRecord(list, rec)`, `entriesBetween(from, to)` (M7); `t`, `money`; `toast`, `confirmDialog`, `emptyState`, `pill`.
- [ ] **Step 1: Write the failing test** (`tests/e2e/M6-fixed.spec.ts`; each test `signedIn(page, fakeDrive())`, `goto('/#settings/fixed')`)
```ts
test('TC-M6-101 / P01 add posts this month', ...);
  // House rent, Rent, 12000, day 5, 2026-12 → toasts 'Fixed expense added' and 'Saved · added to the tracker: 1';
  // IndexedDB entry e-fix-<id>-2026-12 dated 2026-12-05; poll: drive.files has paisaflow-meta.json and paisaflow-entries-2026.json
test('TC-M6-102 / N03 paused posts nothing, resume posts', ...);   // Gym 1500 day 5 Active unticked → no entry; edit, tick, Save → 'Fixed expense saved — future months use the new amount' + 'Saved · added to the tracker: 1'
test('TC-M6-103 / P02 edit amount keeps posted entry', ...);  // 12000 → 13000: Dec entry 12000; no 'added to the tracker' toast; #budget for 2027-01 shows 13,000 (M3 view)
test('TC-M6-104 / P04 delete keeps posted entry', ...);   // confirm text 'Delete “House rent”? Entries already added stay in your history; no new ones will be added.'; toast 'Fixed expense deleted'; Dec entry live; definition deleted:true
test('TC-M6-105 total uses fixedFor', ...);   // 12000 active, 9500 from 2027-01, 3000 paused → 'Total every month' ₹12,000 · '24% of salary'; 12000 row '24% of salary'
test('TC-M6-119 re-save never re-posts a tombstoned auto entry', ...);
test('N01 / N02 / P03 messages and clean-up via the form', ...);   // exact toasts; typed values kept; '  Car EMI  ', 9500.6, 45 → row 'Car EMI' ₹9,501 'day 31'
test('form defaults', ...);   // Category 'Rent', Day 1, Starts '2026-12', Active checked; empty list → 'No fixed expenses yet.'
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M6-fixed.spec.ts` → route `#settings/fixed` renders no "Fixed monthly expenses".
- [ ] **Step 3: Implement** `Fixed.svelte` with the elements and texts of M6-LLD §5.1. Add, Save and Resume run `putRecord('fixed', …)`, then `postDue(today)`, then the toasts in the §5.1 "Call to M4" block. Delete tombstones the definition only. The salary % is `Math.round(amount / salary * 100)`, and 0 when salary is 0. Add the `VIEWS` entry, the dictionary rows and the `M6_TEXTS` additions.
- [ ] **Step 4: Run, expect PASS** — `npx playwright test tests/e2e/M6-fixed.spec.ts` and `npx vitest run src/i18n/dict.m6.test.ts` green.
- [ ] **Step 5: Commit** — `git add src/views/settings/Fixed.svelte tests/e2e/M6-fixed.spec.ts src/App.svelte src/i18n/dict.ts src/i18n/dict.m6.test.ts` · `git commit -m "M6: S8 Fixed monthly"`

### Task 10: S9 Categories

**Covers:** LLD §5.2 · TC-M6-106, 107 (category half) · QA TC-M6-P05, P06, P07, N04, N05 · CAT-01, CAT-02, CAT-05 · OP-M6-2, OP-M6-5, OP-M6-6, OP-M6-11
**Files:** Create `src/views/settings/Categories.svelte`, `tests/e2e/M6-categories.spec.ts`; Modify `src/App.svelte`, `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts`
**Interfaces:** Consumes `validateCategory`, `splitTotal`, `cascadeCategory` (M6); `putRecord`, `putEntry`, `entriesBetween`, `knownYears()` (M7 local); `ensureYears(years)` (M7 sync).
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M6-107 / P05 add Gym → split 105% red', ...);   // Gym, Expense, Want, 5, #123456 → 'Category added'; id /^c-[0-9a-f-]{36}$/; kind 'expense'; pill 'Split total 105%' has the red class
test('N04 / P06 duplicate and self-save', ...);   // '  food ' → 'That category already exists'; edit Food unchanged → 'Category saved'
test('N05 split clamps', ...);   // 140 → 100, -5 → 0 stored
test('TC-M6-106 / P07 delete in-use category', ...);
  // c-shopping with 4 entries: confirm text contains ' Entries using it will show as “Uncategorised”.'; toast 'Category deleted';
  // #tracker shows 'Uncategorised' on those 4 rows (Reports half: M5, see traceability)
test('group None only for non expense/saving', ...);   // Type Income → Group has 'None', Split % hidden; Type Expense → no 'None'
test('type filter chips', ...);   // 'All types' + 'Expense · 10' …
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M6-categories.spec.ts`.
- [ ] **Step 3: Implement** `Categories.svelte` per M6-LLD §5.2. Save runs `await sync.ensureYears(local.knownYears())` (best effort, OP-M6-6), then `putRecord('categories', rec)` and one `putEntry` per `cascadeCategory` result. Add the `VIEWS` entry and the dictionary rows.
- [ ] **Step 4: Run, expect PASS** — spec and dict test green.
- [ ] **Step 5: Commit** — `git add src/views/settings/Categories.svelte tests/e2e/M6-categories.spec.ts src/App.svelte src/i18n/dict.ts src/i18n/dict.m6.test.ts` · `git commit -m "M6: S9 Categories"`

### Task 11: S10 Types

**Covers:** LLD §5.3 · TC-M6-107 (type half) · QA TC-M6-P08, N06, N07, N08 · TYP-01, TYP-02 · OP-M6-3, OP-M6-6 · Review Focus 2
**Files:** Create `src/views/settings/Types.svelte`, `tests/e2e/M6-types.spec.ts`; Modify `src/App.svelte`, `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts`
**Interfaces:** Consumes `validateType`, `canDeleteType`, `cascadeType`, `BEHAV` (M6); `putRecord`, `putEntry`, `entriesBetween`, `knownYears()`; `ensureYears(years)`.
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M6-107 / P08 add Refund (Income) appears in S9', ...);   // toast 'Type added — pick it when you add a category'; #settings/categories Type select has 'Refund'
test('N06 duplicate', ...);   // 'EXPENSE' → 'That type already exists'
test('N08 delete type in use', ...);   // Delete Expense → '“Expense” · categories: 10 · change their type first'; nothing tombstoned
test('N07 last type', ...);   // meta with one live type, no categories → 'Keep at least one type'
test('RF2 cascade reaches a year only on Drive', ...);
  // user type t-x (expense) with category c-x; drive has paisaflow-entries-2025.json with an entry in c-x not cached;
  // change Works as → 'To pay' → that 2025 entry now kind 'payable', status 'open'; toast 'Type saved'
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M6-types.spec.ts`.
- [ ] **Step 3: Implement** `Types.svelte` per M6-LLD §5.3. The table counts live categories per type and local entries per type. Save does `ensureYears(knownYears())`, then `putRecord('types', rec)`, then `putRecord('categories', …)` and `putEntry(…)` for each `cascadeType` result. Delete runs `canDeleteType` first, then confirm, then tombstone. Add the `VIEWS` entry and the dictionary rows.
- [ ] **Step 4: Run, expect PASS** — spec and dict test green.
- [ ] **Step 5: Commit** — `git add src/views/settings/Types.svelte tests/e2e/M6-types.spec.ts src/App.svelte src/i18n/dict.ts src/i18n/dict.m6.test.ts` · `git commit -m "M6: S10 Types"`

### Task 12: Sample data and S11 Preferences (profile, theme, currency, compact sidebar)

**Covers:** LLD §3.10, §5.4 rows Profile…Load sample data · TC-M6-116, 118 · QA TC-M6-P12, P13 · PRF-01, PRF-02, PRF-03 · OP-M6-7, OP-M6-8
**Files:** Modify `src/domain/settings.ts`, `src/domain/settings.test.ts`, `src/App.svelte`, `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts`; Create `src/views/settings/Prefs.svelte`, `tests/e2e/M6-prefs.spec.ts`
**Interfaces:**
```ts
export function buildSampleData(today: string, categories: Category[]): { entries: Entry[]; fixed: Fixed[] };   // today 'YYYY-MM-DD'
```
Consumes `CURRENCIES`; `putPrefs(patch)`, `putEntry`, `putRecord`, `getMeta`, `entriesBetween`; `setTheme(v)`; `go(route)` (M7 `main.ts`).
- [ ] **Step 1: Write the failing test**
```ts
it('buildSampleData (PRF-03)', () => {
  const s = buildSampleData('2026-12-13', seed.categories);
  expect(s.fixed.map(f => [f.name, f.catId])).toEqual([['House rent', 'c-rent'], ['Car loan EMI', 'c-loan-emi']]);
  expect(s.entries.every(e => /^2026-1[12]-\d\d$/.test(e.date) && Number.isInteger(e.amount) && e.amount > 0)).toBe(true);
  expect(new Set(s.entries.map(e => e.catId))).toEqual(new Set(['c-food','c-petrol','c-shopping','c-salary','c-hand-loan-given']));
  expect(new Set(s.entries.map(e => e.id)).size).toBe(s.entries.length);
  expect(buildSampleData('2026-12-13', seed.categories.map(c => c.id === 'c-food' ? { ...c, deleted: true } : c)).entries.some(e => e.catId === 'c-food')).toBe(false);
});
test('TC-M6-116 / P13 load sample data on an empty account', ...);  // toast 'Sample data loaded into your account'; entries + 2 fixed in IndexedDB; button gone; a pre-existing tombstoned entry untouched
test('TC-M6-118 / P12 theme, currency, compact sidebar', ...);   // Dark → html[data-theme=dark]; '$' → #settings/fixed amounts start '$'; compact on → prefs.miniSidebar true, nav labels hidden; prefs.updatedAt increased
test('Edit details opens #settings/details', ...);   // M1 renders it later (TC-M6-202 manual)
```
- [ ] **Step 2: Run it, expect FAIL** — `npx vitest run src/domain/settings.test.ts` and `npx playwright test tests/e2e/M6-prefs.spec.ts`.
- [ ] **Step 3: Implement** `buildSampleData`: port the mockup `seed()` u1 entries and fixed of `sampleFor()`, moved to the current and previous month of `today`. Ids are random, `typeId`/`kind` come from the live category, and the hand loan gets `status: 'open'`. In `Prefs.svelte`, show the profile card with email and phone in `data-nt`. The theme uses `setTheme`, and currency and compact sidebar use `putPrefs`. The sample button shows only when there are no live entries and no live fixed, and it **adds** records only (never replaces).
- [ ] **Step 4: Run, expect PASS** — both commands green.
- [ ] **Step 5: Commit** — `git add src/domain/settings.ts src/domain/settings.test.ts src/views/settings/Prefs.svelte tests/e2e/M6-prefs.spec.ts src/App.svelte src/i18n/dict.ts src/i18n/dict.m6.test.ts` · `git commit -m "M6: S11 preferences and sample data"`

### Task 13: S11 Backup card (Back up now, Download, Restore)

**Covers:** LLD §5.4 Backup rows, §6 (large file, damaged records, token expired, double tap) · TC-M6-110, 111, 112 (e2e) · QA TC-M6-P09, P10, N09, N10 · DP §8 · ADR-016 · OP-M6-9, OP-M6-12 · Review Focus 3, 4
**Files:** Modify `src/views/settings/Prefs.svelte`, `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts`; Create `tests/e2e/M6-backup.spec.ts`
**Interfaces:** Consumes `buildBackup`, `backupFileName`, `parseBackup`, `restoreBackup` (M6); `now({interactive})`, `ensureYears(years)`, `status()`, `mergeFile`, `mergeOne`, `canon` (M7 sync); `knownYears()`, `fileSnapshot`, `getDevice`, `applyMerged`, `getEntry`, `queue` (M7 local); `syncChip`, `relTime`, `dLabel`.
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M6-110 / P09 Back up now', ...);   // pending change; fake Drive delays 300 ms; chip 'Saving…' then /Saved to Google Drive · /; drive.calls has an upload; double click → now() runs once (one upload burst)
test('TC-M6-111 download includes un-cached year', ...);   // drive has 2025 + 2026 files, only 2026 cached → download 'PaisaFlow backup 2026-12-13.json' has entries of both years; toast 'Backup file saved.'
test('download offline', ...);   // Drive routes abort → toast 'Backup file saved. Older years not on this device are missing.'
test('TC-M6-112 / P10 restore', ...);   // setInputFiles(backup) → confirm 'Add back anything missing from this backup of …? Newer changes are kept.' → 'Backup restored: 1 entries'; X stays 700
test('N09 / N10 rejected files', ...);   // 'not json' → 'This file is not a PaisaFlow backup'; sub '2' → 'This backup belongs to a different Google account'
test('damaged records note', ...);   // 2 bad entries → confirm also shows '2 damaged records will be skipped.'
test('RF3 restored HTML name renders as text', ...);   // category '<img src=x onerror=alert(1)>' → #settings/categories shows the literal text, no img element
test('last backup', ...);   // no lastSync → 'Not backed up yet'; entries count = live entries
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M6-backup.spec.ts`.
- [ ] **Step 3: Implement** the Backup card per M6-LLD §5.4. Back up now calls `sync.now({ interactive: true })` straight from the tap, and the button is disabled until it settles. Download runs `ensureYears(knownYears())`, then `buildBackup` with every `fileSnapshot(entriesFile(y)).entries` (tombstones included), then a `Blob` and `<a download>`. Restore reads a `.json` file: if `file.size > 50 * 1024 * 1024` or the read fails, it shows "This file is not a PaisaFlow backup". Otherwise it runs `parseBackup`, then `confirmDialog`, then `restoreBackup`. Add the dictionary rows.
- [ ] **Step 4: Run, expect PASS** — spec and dict test green.
- [ ] **Step 5: Commit** — `git add src/views/settings/Prefs.svelte tests/e2e/M6-backup.spec.ts src/i18n/dict.ts src/i18n/dict.m6.test.ts` · `git commit -m "M6: S11 Backup card"`

### Task 14: S11 Delete my data dialog

**Covers:** LLD §4.5, §5.5, §6 · TC-M6-113, 114, 115 · QA TC-M6-N11, P11, N12 · PRF-03 · ADR-017 · OP-M6-9, OP-M6-10, OP-M6-16 · Review Focus 4
**Files:** Modify `src/views/settings/Prefs.svelte`, `src/i18n/dict.ts`, `src/i18n/dict.m6.test.ts`; Create `tests/e2e/M6-delete.spec.ts`
**Interfaces:** Consumes `deleteMyData`, `DRIVE_FAIL` (M6); `* as auth` from `src/auth/google.ts`, `* as sync` from `src/store/sync.ts`, `* as local` from `src/store/local.ts` passed as `DeleteDeps`; `getBoot().sub`; `go('#login')`.
- [ ] **Step 1: Write the failing test**
```ts
test('TC-M6-113 / N11 Confirm needs exact DELETE', ...);   // 'delete' → disabled; '  DELETE ' → enabled; Esc closes, nothing changed
test('TC-M6-114 / P11 deletes Drive, local, revokes', ...);
  // drive: meta, entries-2025 (not cached), entries-2026 → all 3 DELETEd; indexedDB.databases() lacks 'paisaflow-1';
  // fake GIS revoke called; toast 'Your data was deleted'; hash '#login'; localStorage boot {sub:null, lang:'en', theme:'light'}
test('TC-M6-115 / N12 offline', ...);   // Drive routes abort('internetdisconnected') → toast DRIVE_FAIL text; IndexedDB intact; drive.files unchanged; a later edit is pushed (sync restarted)
test('RF4 double tap starts one run', ...);   // dblclick Confirm → Drive list requested once
test('local delete failure offers Try again', ...);   // addInitScript makes the first indexedDB.deleteDatabase fail → toast "Couldn't save. Try again." (D-30) + 'Try again'; click → database gone, 'Your data was deleted'
```
- [ ] **Step 2: Run it, expect FAIL** — `npx playwright test tests/e2e/M6-delete.spec.ts`.
- [ ] **Step 3: Implement** the dialog in `Prefs.svelte` as a native `<dialog>` styled with the mockup modal classes. M7 `confirmDialog` closes on confirm, so it cannot keep the buttons disabled during the run or offer Try again (M6-LLD §5.5). The dialog shows the proposed body text and the label "Type DELETE to confirm", with autofocus and `autocomplete="off"`. Confirm is enabled when `input.trim() === 'DELETE'` and calls `deleteMyData(...)` synchronously in the click handler, with a `running` flag that disables both buttons. Each `step` result is handled per M6-LLD §5.5. **Try again** calls `local.destroy(sub)` again and, if it succeeds, continues with `clearBootSub()`, `auth.revoke()` (errors ignored) and the success path (ADR-017 steps 5→7). Add the dictionary rows.
- [ ] **Step 4: Run, expect PASS** — spec and dict test green.
- [ ] **Step 5: Commit** — `git add src/views/settings/Prefs.svelte tests/e2e/M6-delete.spec.ts src/i18n/dict.ts src/i18n/dict.m6.test.ts` · `git commit -m "M6: Delete my data dialog"`

### Task 15: Full-module verification and traceability

**Covers:** all of the above; manual cases TC-M6-201…207
**Files:** none (only fix whatever the commands below reveal)
- [ ] **Step 1:** `npm run check` → 0 errors, 0 warnings.
- [ ] **Step 2:** `npm test` → all Vitest files pass, including the M7 / M3 / M4 suites (no regressions).
- [ ] **Step 3:** `npm run e2e` → all specs pass on `desktop` and `mobile`, including `login.spec.ts`.
- [ ] **Step 4:** `grep -rn "{@html" src/views/settings` → no matches; `grep -rn "store/drive\|fetch(" src/views/settings src/domain/settings.ts src/domain/backup.ts` → no matches (L1, L2).
- [ ] **Step 5: Commit** fixes only if Steps 1–4 required any: `git commit -m "M6: verification fixes"`

**Traceability (every QA case in `Docs/Testcase/MD/M6-Settings-Testcases.md`):**

| QA case | Test-Spec | Task | Test |
|---|---|---|---|
| TC-M6-P01 | TC-M6-101 | 9 | `M6-fixed` TC-M6-101 / P01 |
| TC-M6-P02 | TC-M6-103 | 9 | `M6-fixed` TC-M6-103 / P02 |
| TC-M6-P03 | TC-M6-005 | 2, 9 | `settings.test` TC-M6-005 / P03; `M6-fixed` N01 / N02 / P03 |
| TC-M6-N01 | TC-M6-003 | 2, 9 | `settings.test` TC-M6-003 / N01; `M6-fixed` N01 / N02 / P03 |
| TC-M6-N02 | TC-M6-004 | 2, 9 | `settings.test` TC-M6-004 / N02; `M6-fixed` N01 / N02 / P03 |
| TC-M6-P04 | TC-M6-104 | 9 | `M6-fixed` TC-M6-104 / P04 |
| TC-M6-N03 | TC-M6-102 | 9 | `M6-fixed` TC-M6-102 / N03 |
| TC-M6-P05 | TC-M6-107 | 10 | `M6-categories` TC-M6-107 / P05 |
| TC-M6-N04 | TC-M6-006 | 3, 10 | `settings.test` TC-M6-006 / N04 / P06; `M6-categories` N04 / P06 |
| TC-M6-P06 | TC-M6-006 | 3, 10 | same as N04 |
| TC-M6-N05 | TC-M6-007 | 3, 10 | `settings.test` TC-M6-007 / N05; `M6-categories` N05 |
| TC-M6-P07 | TC-M6-106 | 10 | `M6-categories` TC-M6-106 / P07 (Tracker half; Reports half is asserted when M5 lands) |
| TC-M6-P08 | TC-M6-107 | 11 | `M6-types` TC-M6-107 / P08 |
| TC-M6-N06 | TC-M6-008 | 3, 11 | `settings.test` TC-M6-008 / N06; `M6-types` N06 |
| TC-M6-N07 | TC-M6-009 | 3, 11 | `settings.test` TC-M6-009 / N07; `M6-types` N07 |
| TC-M6-N08 | TC-M6-010 | 3, 11 | `settings.test` TC-M6-010 / N08; `M6-types` N08 |
| TC-M6-P09 | TC-M6-110 | 13 | `M6-backup` TC-M6-110 / P09 |
| TC-M6-P10 | TC-M6-112 | 6, 13 | `backup.restore.test` TC-M6-112 / P10; `M6-backup` TC-M6-112 / P10 |
| TC-M6-N09 | TC-M6-016 | 5, 13 | `backup.test` TC-M6-016 / N09; `M6-backup` N09 / N10 |
| TC-M6-N10 | TC-M6-017 | 5, 13 | `backup.test` TC-M6-017 / N10; `M6-backup` N09 / N10 |
| TC-M6-N11 | TC-M6-113 | 14 | `M6-delete` TC-M6-113 / N11 |
| TC-M6-P11 | TC-M6-114 | 7, 14 | `backup.test` TC-M6-019; `M6-delete` TC-M6-114 / P11 |
| TC-M6-N12 | TC-M6-115 | 7, 14 | `backup.test` TC-M6-020; `M6-delete` TC-M6-115 / N12 |
| TC-M6-P12 | TC-M6-118 | 12 | `M6-prefs` TC-M6-118 / P12 |
| TC-M6-P13 | TC-M6-116 | 12 | `settings.test` buildSampleData; `M6-prefs` TC-M6-116 / P13 |
| TC-M6-P14 | TC-M6-117 | 8 | `M6-lang` TC-M6-117 / P14 |

Test-Spec ids with no QA case: TC-M6-001, 002, 011 (Task 1); 012, 013, 014, 108, 109 (Task 4); 015, 018 (Task 5); 019, 020 (Task 7); 105, 119 (Task 9); 111 (Task 13). **Manual** (need a real device, a real Google account or a human judgement): TC-M6-201 (the sidebar group belongs to M7), 202 (the S2 edit form arrives with M1), 203 (iOS zoom and layout check on a 360 px phone), 204 (keyboard and focus-ring review), 205 (Android TWA file picker), 206 (translation quality in 6 languages), 207 (real Drive › Manage apps).

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

1. Backup tombstone without a valid date is counted as skipped (D-29).
2. Failure toast "Couldn't save. Try again." with Try again, awaiting sign-off (D-30).
Also: Task 1 replaces M4's inline "Uncategorised" with `catLabel` (D-27).

## Self-review

- Coverage: every M6-LLD §3 and §4 export has a task (1–7). Every §5 screen has a task (8–14). All 26 QA cases and all Test-Spec ids are mapped. Manual ids are listed with reasons.
- Gaps found and fixed:
  - `validateFixed` needs the category list, so Task 2 updates the LLD signature.
  - M1 `ensureToken` can resolve `null` (Review Focus 1).
  - `confirmDialog` cannot keep its buttons disabled during the delete run, so Task 14 uses its own `<dialog>`.
  - "Try again" continues with ADR-017 steps 6–7.
  - Cascade over years not on the device (OP-M6-6, Task 11).
  - The 50 MB restore limit (Task 13).
- Type consistency:
  - `Result<R>` is shared by the three validators.
  - Message keys carrying `{name}`/`{n}` match `t(key, vars)` in M7-LLD §7.2.
  - `DeleteDeps.auth.revoke(token)` accepts M1's zero-arg `revoke()`.
  - The Overall §7 signatures are copied unchanged in "Depends on".
