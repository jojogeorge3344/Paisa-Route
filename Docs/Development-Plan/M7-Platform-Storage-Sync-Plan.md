# M7 Platform, Storage & Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In the PaisaFlow pipeline this plan is executed by `paisaflow-lead` (see `.claude/skills/paisaflow-module-pipeline/SKILL.md`).

**Goal:** Build the local-first platform that every screen runs on: an IndexedDB store per account, Drive sync with merge, i18n, theme and components, a guarded router with the app shell, and the PWA files.
**Architecture:** `store/local.ts` is the only writer: it stamps, keeps memory copies and queues file names in an outbox. `store/sync.ts` runs pull → merge → push per file through `store/drive.ts`, using an `ensureToken()` token. `main.ts` boots from local data, guards the route and notifies `App.svelte`, which holds `route` in `$state`.
**Tech Stack:** Svelte 5, TypeScript strict, Vite, Vitest and Playwright, all present (ADR-022, ADR-024). **Add `fake-indexeddb`** in Task 2, as ADR-022 says ("added when `store/local.ts` lands"). `jsdom` is needed for the DOM tests but no ADR names it (Resolved Decision 3). M7 does not use Chart.js, jsPDF or ExcelJS.
**Spec:** `Docs/LLD/M7-LLD.md` · `Docs/Test-Spec/M7-Test-Spec.md` · `Docs/Testcase/MD/M7-Platform-Storage-Sync-Testcases.md` · OP-M7-1…13 (Overall TDD §9)
**Depends on (Overall LLD §7):**
- **M1 `ensureToken({interactive})`** ("Resolves an access token or rejects"). It does not exist yet. Task 8 adds a minimal version with the M1-LLD §3.1 signature, `Promise<string | null>`, marked `shortcut:`. M1 plan Task 4 replaces it. `sync` treats both `null` and a rejection as state `token`.
- **M1 `invalidateToken()`.** Used by M7-LLD §6.8 but absent from §7. Task 8 adds it, and M1 plan Task 4 owns it afterwards.
- **M1 `signIn()`, `signOut()`, `authState()`.** These exist and are used as they are.
- **M1 `onboardingStep(meta)`** ("Returns `details`, `income` or `done`"). Task 8 creates `src/domain/onboarding.ts` holding only this function. M1 plan Task 2 must then *modify* that file, not create it.
- **M6 `SEED_TYPES` and `SEED_CATEGORIES`.** These are missing. Task 1 checks `SEED_IDS` against M6-LLD §2.2. M6 plan Task 1 adds the cross-check test ("seed ids equal M7 SEED_IDS").

## Global Constraints
- L1: views call only `domain/*` and `store/local.ts`, never `drive.ts` or `fetch`. L2: `domain/*` is pure. L3: only `sync.ts` talks to Drive, using a token from `ensureToken()`.
- L4: every write goes stamp → transaction → `queue` → emit `change`. Only `applyMerged` and `insertIfAbsent` skip restamping.
- L5: visible text goes through `t()`. User or Drive text is rendered with `{value}` or `esc()`, never `{@html}` (ADR-020). L6: money in whole rupees, months `YYYY-MM`, dates `YYYY-MM-DD`, all in local time.
- Records are `{ id, updatedAt: number, deviceId: string, deleted: boolean }`. Delete with a tombstone, never remove the row.
- Device id is `d-` + `crypto.randomUUID().slice(0, 8)`. `SEED_IDS`, `b-*` and `e-fix-*` are never purged.
- Constants come only from `config.ts`: `DEBOUNCE_MS` 3000, `PULL_MS` 300000, `BACKOFF_MS` [5000, 30000, 120000, 600000] (holds at the last value), `TOMBSTONE_TTL_MS` 90 days, `SCHEMA` 1.
- The token lives only in memory. `paisaflow-boot` holds `{ sub, lang, theme }` and nothing else. Scope is `openid email profile https://www.googleapis.com/auth/drive.appdata`.
- The CSP meta in `index.html` already matches LLD §9.2, minus `frame-ancestors` (ADR-021); do not loosen it. Paths stay relative (`base: './'`).
- Tests:
  - Vitest files sit beside the code as `src/**/<file>.test.ts`, with today fixed at 2026-12-13.
  - Fake timers must leave `setImmediate` real, or fake-indexeddb stalls: `toFake: ['setTimeout','clearTimeout','setInterval','clearInterval','Date']`.
  - Playwright files are `tests/e2e/M7-<screen>.spec.ts`, with Google and Drive faked through `page.route`. Never call real Google.
  - Every test title carries its QA or Test-Spec id.

## Review Focus
1. **A corrupt download is treated as an empty remote**, which would overwrite Drive (§6.8 says "treat as 5xx"). Task 9: body `'{"sch'` → `failed`, no POST or PATCH, outbox kept.
2. **An empty meta is uploaded before onboarding.** M1 `restore()` would then see a returning user (ADR-008; §6.6 "skip upload part"). Task 9: `getMeta()` null → no upload of `paisaflow-meta.json`.
3. **A `SchemaError` inside `syncFile` still uploads** (OP-M7-4; TC-016 only tests `mergeFile`). Task 9: remote schema 2 → no PATCH, `failed`.
4. **A failed `applyMerged` still uploads** (§10). Task 9: `applyMerged` rejects → no PATCH, outbox kept.
5. **A corrupt `paisaflow-boot` crashes boot** (§4.1, §10). Task 2: value `'{'` → defaults `{ sub: null, lang: 'en', theme: 'auto' }`.

Task 4 also checks that a remote record without a string `id` is dropped (§6.2).

## File Structure
| File | Action | LLD |
|---|---|---|
| `package.json` (`fake-indexeddb`, `jsdom` dev) | Modify | ADR-022 |
| `src/config.ts` + `.test.ts` | Modify / Create | §2 |
| `src/store/local.ts` + `.test.ts` (also the shared types `Rec`, `Entry`, `Meta`, `Boot`, `Device`) | Create | §2, §4 |
| `src/store/sync.ts`, `sync.test.ts` (pure), `sync.int.test.ts` (integration) | Create | §6 |
| `src/store/drive.ts` + `.test.ts`; `drive.fake.ts` (test helper: mock Drive behind the five URLs, `makeDevice()`) | Create | §5 |
| `src/i18n/dict.ts`, `translate.ts` + `.test.ts` | Create | §7 |
| `src/auth/google.ts` + `.test.ts` (minimal `ensureToken`, `invalidateToken`) | Modify | M1-LLD §3.1 |
| `src/domain/onboarding.ts` + `.test.ts` (`onboardingStep` only) | Create | M1-LLD §3.3 |
| `src/ui/ui.ts` (functions), `Toast`, `ConfirmDialog`, `SyncChip`, `EmptyState`, `Pill`, `StepIndicator`, `Shell`, `Placeholder` `.svelte`, `ui.test.ts` | Create | §3.4–3.5, §8 |
| `src/ui/theme.css` | Modify | §8.1 |
| `src/main.ts` + `main.test.ts`, `src/App.svelte` | Modify / Create | §3 |
| `public/sw.js`, `public/manifest.webmanifest`, `vite.config.ts`, `index.html` | Create / Modify | §9 |
| `tests/e2e/M7-shell.spec.ts` | Create | §3, §6.10 |
| `tests/e2e/login.spec.ts` | Keep. This is the regression gate and must pass unchanged. | — |

## Tasks

### Task 1: Shared constants
**Covers:** LLD §2, Overall §8, TC-M7-042 (partial), R-M7-2
**Files:** Modify `src/config.ts`; Test `src/config.test.ts`
**Interfaces:** Produces `META_FILE`, `entriesFile(y: number | string): string`, `yearOfFile(n: string): number | null`, `SCHEMA`, `DEBOUNCE_MS`, `PULL_MS`, `BACKOFF_MS: readonly number[]`, `TOMBSTONE_TTL_MS`, `SEED_IDS: ReadonlySet<string>`
- [ ] **Step 1: Write the failing test**
```ts
it('entriesFile / yearOfFile', () => { expect(entriesFile(2026)).toBe('paisaflow-entries-2026.json');
  expect(yearOfFile('paisaflow-entries-2026.json')).toBe(2026); expect(yearOfFile('paisaflow-meta.json')).toBeNull(); });
it('TC-M7-042 SEED_IDS = the 21 ids of M6-LLD §2.2', () => expect(SEED_IDS.size).toBe(21)); // + exact list: t-exp…t-sav, c-rent…c-borrowed
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/config.test.ts` reports `entriesFile` is not exported.
- [ ] **Step 3: Implement** the values verbatim from LLD §2. The existing exports stay.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/config.ts src/config.test.ts && git commit -m "M7: shared constants and SEED_IDS"`

### Task 2: Boot pointer and per-account database
**Covers:** §4.1, §10, OP-M7-1, ADR-007, TC-M7-035, 039 (local), 040, QA TC-M7-N07, Review Focus 5
**Files:** Create `src/store/local.ts`, `local.test.ts`; Modify `package.json`
**Interfaces:** Produces `getBoot(): Boot`, `setBoot(p: Partial<Boot>): void`, `clearBootSub(): void`, `open(sub: string): Promise<void>`, `close(): void`, `destroy(sub: string): Promise<void>`, `getMeta(): Meta | null`, `getDevice(): Device`, `saveDevice(p: Partial<Device>): Promise<void>` (persists `fileIds`/`lastSync`/`lastPull`; missing from LLD §1, so add it there), `on(ev: 'change' | 'versionchange', fn: () => void): () => void`
- [ ] **Step 1: Write the failing test** (`import 'fake-indexeddb/auto'`, with a Map-backed `localStorage` stub)
```ts
it('Review Focus 5: corrupt boot → defaults', () => { localStorage.setItem('paisaflow-boot', '{');
  expect(getBoot()).toEqual({ sub: null, lang: 'en', theme: 'auto' }); });
it('clearBootSub keeps lang, theme (WF-07)', ...);
it('TC-M7-035 / TC-M7-N07 open(A), open(B): paisaflow-A and paisaflow-B, A data not visible in B', ...);
it('first open creates device /^d-[0-9a-f]{8}$/', ...);
it('TC-M7-039 (local) other connection deletes db → versionchange emitted, connection closed', ...);
it('TC-M7-040 destroy with a blocking connection resolves ≤ 3 s', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/local.test.ts` reports it cannot find `./local.ts`.
- [ ] **Step 3: Implement** per §4.1 (database version 1 with four stores and a `date` index).
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add package.json package-lock.json src/store/local.ts src/store/local.test.ts && git commit -m "M7: boot pointer and per-account IndexedDB"`

### Task 3: Stamping and writes
**Covers:** §4.2, §4.3, ADR-018, ADR-012, OP-M7-2, OP-M7-3, TC-M7-009, 010, 020–023, 025, 026
**Files:** Modify `src/store/local.ts`, `local.test.ts`
**Interfaces:** Produces the §7 functions verbatim:
```ts
export function stamp<T extends object>(rec: T): T & Rec;
export function putProfile(patch: Partial<Profile>): Promise<void>;
export function putPrefs(patch: Partial<Prefs>): Promise<void>;
export function putRecord<L extends MetaList>(list: L, rec: Meta[L][number]): Promise<void>;
export function putEntry(rec: Entry): Promise<void>;
export function deleteEntry(id: string): Promise<void>;
export function moveEntry(old: Entry, newRec: Entry): Promise<void>;
export function insertIfAbsent(rec: Entry): Promise<boolean>;
export function getEntry(id: string): Entry | undefined;
export function entriesInYear(y: number): Entry[];
export function queue(file: string): Promise<void>;
export function outboxFiles(): Promise<{ file: string; seq: number }[]>;
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M7-009 lastSeen 2000, now 1500 → 2001 then 2002; lastSeen persisted after reopen', ...);
it('TC-M7-010 lastSeen 1000, now 5000 → updatedAt 5000, own deviceId', ...);
it('TC-M7-020 insertIfAbsent empty → true; updatedAt 0 kept; entries-2026 queued; lastSeen unchanged', async () => {
  expect(await insertIfAbsent(fix('e-fix-f-1-2026-12', 0))).toBe(true); expect(getEntry('e-fix-f-1-2026-12')!.updatedAt).toBe(0); });
it('TC-M7-021 live exists → false, unchanged, nothing queued', ...);
it('TC-M7-022 tombstone exists → false', ...);
it('TC-M7-023 getEntry returns tombstone; entriesInYear(2026) excludes it', ...);
it('TC-M7-025 moveEntry e-5 2026-12-31 → 2027-01-02 under newRec.id; both files queued', ...);
it('TC-M7-026 queue twice → one row, seq increased', ...);
it('OP-M7-3 putProfile/putPrefs carry deviceId', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/local.test.ts` reports `stamp is not a function`.
- [ ] **Step 3: Implement** per §4.2–§4.3, with one `readwrite` transaction per write. `insertIfAbsent` never stamps.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/store/local.ts src/store/local.test.ts && git commit -m "M7: stamped writes, outbox, insertIfAbsent, moveEntry"`

### Task 4: Merge rules (pure)
**Covers:** §6.1–§6.5, ADR-018, OP-M7-3, OP-M7-4, R-M7-2, TC-M7-001–008, 012–016, 024, 120
**Files:** Create `src/store/sync.ts` (pure part only, with no `local` import), `sync.test.ts`
**Interfaces:** Produces:
```ts
export class SchemaError extends Error {}
export type MetaFile = { schema: number } & Meta;
export type EntriesFile = { schema: number; year: number; entries: Entry[] };
export function mergeOne<T extends Partial<Rec>>(a: T | null | undefined, b: T | null | undefined): T | null | undefined;
export function merge<T extends Rec>(local: T[], remote: unknown[]): T[];
export function purge<T extends Rec>(list: T[], now: number): T[];
export function mergeFile<F extends MetaFile | EntriesFile>(local: F, remote: F | null, now?: number): F;
export function canon(v: unknown): string;
```
- [ ] **Step 1: Write the failing test** (Test-Spec helper `r(id, t, dev, del)`)
```ts
it('TC-M7-001 union sorted by id', () => expect(merge([r('a',1,'d1')], [r('b',1,'d2')]).map(x => x.id)).toEqual(['a','b']));
it('TC-M7-002 larger updatedAt wins (300)', ...);  it('TC-M7-003 tie → d-bb, both orders', ...);
it('TC-M7-004/005 tombstone vs live by updatedAt', ...);  it('TC-M7-006 100 random cases, all permutations equal canon', ...);
it('TC-M7-007 prefs lang de wins (12 > 10)', ...);  it('TC-M7-008 missing deviceId = "" no error', ...);
it('TC-M7-012 T-90d-1ms purged', ...);  it('TC-M7-013 T-90d and T-89d kept', ...);
it('TC-M7-014 c-food, b-2026-01, e-fix-f-1-2026-01 and old live kept', ...);
it('TC-M7-015 canon', () => expect(canon({b:1,a:{d:2,c:3}})).toBe(canon({a:{c:3,d:2},b:1})));
it('TC-M7-016 schema 2 → SchemaError', () => expect(() => mergeFile(local, { ...remote, schema: 2 })).toThrow(SchemaError));
it('TC-M7-024 auto-post updatedAt 0 loses to edit 5000', ...);  it('TC-M7-120 file restore: newer wins, nothing removed', ...);
it('drops records without string id', () => expect(merge([], [{ amount: 1 }, null, { id: 5 }])).toEqual([]));
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/sync.test.ts` reports it cannot find `./sync.ts`.
- [ ] **Step 3: Implement** per §6.1–§6.5.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/store/sync.ts src/store/sync.test.ts && git commit -m "M7: record-level LWW merge, purge, canon"`

### Task 5: Read API and sync helpers
**Covers:** §4.4, §4.5, TC-M7-011, 028, 036, 037, 038, 041
**Files:** Modify `src/store/local.ts`, `local.test.ts`
**Interfaces:** Consumes `mergeOne` (Task 4). Produces `entriesBetween(from: string, to: string): Entry[]`, `knownYears(): number[]`, `dataVersion(): number`, `fileSnapshot(name: string): MetaFile | EntriesFile | null`, `applyMerged(name: string, merged: MetaFile | EntriesFile): Promise<void>`, `clearOutbox(file: string, seqAtStart: number | null): Promise<void>`
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M7-036 entriesBetween("2026-12-01","2026-12-31") → the two live Dec entries, sorted, inclusive', ...);
it('TC-M7-037 knownYears = [2023, 2025, 2026]', ...);
it('TC-M7-038 dataVersion +1 put; same after false insert; +1 writing merge; same after no-op merge', ...);
it('TC-M7-011 applyMerged updatedAt 9000, stamp at 4000 → 9001', ...);
it('TC-M7-028 applyMerged with 7000 keeps local 8000', ...);
it('TC-M7-041 applyMerged(META_FILE) keeps 5000 / d-x; queue → outbox paisaflow-meta.json', ...);
it('clearOutbox keeps the row when seq moved on', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/local.test.ts` reports `entriesBetween is not a function`.
- [ ] **Step 3: Implement** per §4.4–§4.5.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/store/local.ts src/store/local.test.ts && git commit -m "M7: local read API and merge helpers"`

### Task 6: Drive REST client and mock Drive
**Covers:** §5, §2 `DriveError`, §6.8 (invalid JSON), TC-M7-104 (request shape)
**Files:** Create `src/store/drive.ts`, `drive.fake.ts`, `drive.test.ts`
**Interfaces:** Produces `class DriveError extends Error { status: number; reason: string }`, `list(token): Promise<{ id: string; name: string; modifiedTime: string }[]>`, `download(token, id): Promise<unknown>`, `create(token, name, json): Promise<{ id: string }>`, `update(token, id, json): Promise<void>`, `remove(token, id): Promise<void>`. The test helper provides `fakeDrive(): { files, calls, fail(match: RegExp, status: number, reason?: string, times?: number), fetch }` and `makeDevice(sub?)`, which gives a fresh `IDBFactory` plus `vi.resetModules()` and returns `{ local, sync }`.
- [ ] **Step 1: Write the failing test**
```ts
it('list GETs …/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime) with "Bearer tok"', ...);
it('TC-M7-104 create POSTs multipart with parents ["appDataFolder"]', ...);
it('403 → DriveError(403, "storageQuotaExceeded")', ...);  it('fetch TypeError → DriveError(0, "network")', ...);
it('Review Focus 1: invalid JSON → DriveError(500)', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/drive.test.ts` reports it cannot find `./drive.ts`.
- [ ] **Step 3: Implement** the five calls with the URLs from §5. A parse failure throws `DriveError(500, 'invalidJson')`.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/store/drive.ts src/store/drive.fake.ts src/store/drive.test.ts && git commit -m "M7: Drive REST v3 client and mock Drive"`

### Task 7: i18n
**Covers:** §7, ADR-019, FRD §9.6, LNG-01/02, OP-M7-7, OP-M7-10, TC-M7-018, 030–033, QA TC-M7-N10, P07, P08 (unit)
**Files:** Create `src/i18n/dict.ts`, `translate.ts`, `translate.test.ts`; Modify `package.json` (`jsdom` dev dependency, D-03)
**Interfaces:** Produces `DICT`, `LANGS: readonly (readonly [code, native, english, locale])[]`, `getLang(): string`, `setLangLocal(code: string): void` (used by §3.2 boot; missing from LLD §1, so add it there), `setLang(code: string): void`, `t(text: string, vars?: Record<string, string | number>, lang?: string): string` (`lang` defaults to `getLang()`, D-14), `translateDOM(root: Element): void`, `names(): { mon: string[]; dow: string[] }`, `ymLabel(ym: string): string`, `dLabel(d: string): string` (mockup format, e.g. "13 Dec"), `money(n: number): string`, `relTime(ms: number, now?: number): string`
- [ ] **Step 1: Write the failing test** (the `translateDOM` case uses `// @vitest-environment jsdom`)
```ts
it('TC-M7-030 / TC-M7-N10 de: key → "Übersicht"; missing key → English', () => { setLangLocal('de');
  expect(t('Dashboard')).toBe('Übersicht'); expect(t('No such key')).toBe('No such key'); });
it('D-14 explicit lang overrides current language', () => { setLangLocal('en'); expect(t('Dashboard', {}, 'de')).toBe('Übersicht'); expect(t('Dashboard')).toBe('Dashboard'); });
it('TC-M7-031 ml {name} "Akhil" unchanged', ...);
it('TC-M7-032 / TC-M7-P07 translateDOM leaves data-nt email, +91, PaisaFlow, note "Food"', ...);
it('TC-M7-033 ymLabel("2026-12") de = "Dezember 2026"; ta month/weekday from Intl ta-IN', ...);
it('TC-M7-018 relTime 30 s/59 min/3 h/2 d → "just now", "59 min ago", "3 h ago", dLabel', ...);
it('OP-M7-10 money(-1234567) = "−₹12,34,567"', ...);  it('setLang ignores unknown code', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/i18n/translate.test.ts` reports the module is not found.
- [ ] **Step 3: Implement** per §7.
  - `dict.ts` copies the mockup `R` array (lines 217–824) and adds the ten §7.1 keys in English only (Resolved Decision 4).
  - `setLang` gets `toast` and `render` injected by Task 12.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add package.json package-lock.json src/i18n && git commit -m "M7: i18n dictionary and translate"`

### Task 8: M1 bridge (token and onboarding step)
**Covers:** Overall §7 `ensureToken`, `onboardingStep`; M1-LLD §3.1, §3.3; OP-M7-5, OP-M7-11
**Files:** Modify `src/auth/google.ts`, `google.test.ts`; Create `src/domain/onboarding.ts`, `onboarding.test.ts`
**Interfaces:** Produces `ensureToken({ interactive = false }: { interactive?: boolean } = {}): Promise<string | null>`, `invalidateToken(): void`, `onboardingStep(meta: Meta | null): 'details' | 'income' | 'done'`
- [ ] **Step 1: Write the failing test**
```ts
it('ensureToken returns cached token when ≥ 60 s remain, no GIS request', ...);
it('ensureToken silent failure → null, never throws', ...);
it('invalidateToken → next ensureToken requests again', ...);
it('onboardingStep: no job/phone → details; no income/onboardedAt → income; else done', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/auth/google.test.ts src/domain/onboarding.test.ts` reports `ensureToken is not a function`.
- [ ] **Step 3: Implement:**
  - `ensureToken`: one `request({ prompt: '' })` after `initAuth()` if needed, marked `// shortcut: no login_hint/sub check/needsTap; M1 plan Task 4 replaces`.
  - `onboardingStep`: verbatim from M1-LLD §3.3.
- [ ] **Step 4: Run, expect PASS:** same command, green; the existing four auth tests still pass.
- [ ] **Step 5: Commit:** `git add src/auth src/domain/onboarding.ts src/domain/onboarding.test.ts && git commit -m "M7: minimal ensureToken/invalidateToken and onboardingStep"`

### Task 9: `syncFile`, errors, status, chip text
**Covers:** §6.6, §6.7, §6.8, §6.10, OP-M7-4, OP-M7-5, TC-M7-017, 027, 101, 103–110, QA TC-M7-P03, N02, N03, N04, N05, Review Focus 1–4
**Files:** Modify `src/store/sync.ts`; Create `src/store/sync.int.test.ts`
**Interfaces:** Consumes Task 8 (`ensureToken`, `invalidateToken`), `local.*` (Tasks 2, 3, 5) and `drive.*` (Task 6). Produces:
```ts
export type SyncState = 'saved' | 'saving' | 'offline' | 'token' | 'failed' | 'quota';
export interface Status { state: SyncState; lastOk: number | null; pending: number; attempt: number }
export function syncFile(name: string, opts: { interactive: boolean }): Promise<void>;
export function status(): Status;
export function chipText(s: Status, lang?: string): string;
export function on(ev: 'status', fn: (s: Status) => void): () => void;
```
- [ ] **Step 1: Write the failing test** (`vi.mock('../auth/google.ts')`, `fakeDrive().fetch`, `makeDevice()`)
```ts
it('TC-M7-017 chipText exact', () => {
  expect(chipText({ state: 'saved', lastOk: NOW - 120_000, pending: 0, attempt: 0 })).toBe('Saved to Google Drive · 2 min ago');
  // 'Saving…' | 'Offline: changes saved on this phone' | 'Tap to back up to Google Drive' | 'Backup failed, retrying'
  // | 'Your Google Drive is full; backup paused'; saved + lastOk null → 'Saved to Google Drive'
});
it('TC-M7-103 merged = remote → GET only', ...);  it('TC-M7-104 missing → POST, id in device.fileIds', ...);
it('TC-M7-105 / TC-M7-N05 cached id 404 → list(), created from local copy', ...);
it('TC-M7-106 two entries-2027 → merged, PATCH smaller id, DELETE other', ...);
it('TC-M7-107 / TC-M7-N03 token null → no Drive call, token, outbox kept; interactive → saved', ...);
it('TC-M7-108 401 once → invalidateToken, silent retry ok', ...);
it('TC-M7-109 / TC-M7-N04 403 insufficientPermissions → token, no retry timer', ...);
it('TC-M7-110 / TC-M7-N02 403 storageQuotaExceeded → quota; putEntry still saved + queued', ...);
it('TC-M7-027 edit during sync (seq 3→4) keeps outbox row', ...);
it('TC-M7-101 / TC-M7-P03 two devices: e-1 deleted, e-2 present everywhere', ...);
it('Review Focus 1–4: invalid JSON / null meta / schema 2 / applyMerged rejects → no POST/PATCH', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/sync.int.test.ts` reports `syncFile is not a function`.
- [ ] **Step 3: Implement** per §6.6–§6.8 and §6.10. `chipText` uses `t()` and `relTime()`.
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/store/sync.ts src/store/sync.int.test.ts && git commit -m "M7: syncFile, error mapping, chip text"`

### Task 10: Scheduling, back-off, restore, ensureYears, removeAll
**Covers:** §6.8 back-off, §6.9, OP-M7-6, OP-M7-8, OP-M7-12, TC-M7-019, 039, 043, 102, 111–119, 121–123, QA TC-M7-P01, P02, P04, P05, N01, N06
**Files:** Modify `src/store/sync.ts`, `sync.int.test.ts`
**Interfaces:** Produces (from §7):
```ts
export function start(): void;
export function stop(): void;
export function schedule(): void;
export function now(opts?: { interactive?: boolean }): Promise<void>;
export function restore(): Promise<{ found: boolean }>;
export function ensureYears(years: number[]): Promise<{ ok: boolean; missing: number[]; reason: SyncState | null }>;
export function removeAll(opts?: { interactive?: boolean }): Promise<void>; // §7 removeAll() + §6.9 {interactive}
```
- [ ] **Step 1: Write the failing test**
```ts
it('TC-M7-019 delays 5 s, 30 s, 2 min, 10 min, 10 min; success resets', ...);
it('TC-M7-102 / TC-M7-P01 change → after 3000 ms one GET + one PATCH entries-2026; "Saved to Google Drive · just now"', ...);
it('TC-M7-111 / TC-M7-N01 PATCH 500×3 then 200 → retries at 5 s, 30 s, 2 min, saved', ...);
it('TC-M7-112 hidden → push without debounce', ...);  it('TC-M7-113 / TC-M7-P02 offline 3 entries → online → saved', ...);
it('TC-M7-114 start() on 2027-01-10 pulls meta, entries-2027, entries-2026', ...);
it('TC-M7-115 / TC-M7-P04 5-min pull brings other device entry, change emitted', ...);
it('TC-M7-116 / TC-M7-P05 restore downloads 2024–2026, 2024 loan present; ensureYears([2024]) no request', ...);
it('TC-M7-117 no meta → {found:false}, nothing uploaded', ...);
it('TC-M7-123 / TC-M7-N06 list network/500/no token → rejects DriveError, nothing written', ...);
it('TC-M7-118 ensureYears([2023,2022]) one GET, 2022 skipped, dataVersion up; repeat no request', ...);
it('TC-M7-121 offline → {ok:false, missing:[2023], reason:"offline"}', ...);
it('TC-M7-119 A setLang("ta") → B prefs.lang "ta" after pull; toast only on A', ...);
it('TC-M7-043 / TC-M7-122 removeAll deletes 4 incl. uncached, 404 ok, fileIds empty; 500 → rejects', ...);
it('TC-M7-039 versionchange → stop(), vi.getTimerCount() 0', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/store/sync.int.test.ts` reports `start is not a function`.
- [ ] **Step 3: Implement** the §6.9 trigger table with a single-flight `run(files)`, one token per run, and `BACKOFF_MS[min(attempt, 3)]`. `stop()` removes every listener and timer.
- [ ] **Step 4: Run, expect PASS:** `npx vitest run src/store`, green.
- [ ] **Step 5: Commit:** `git add src/store/sync.ts src/store/sync.int.test.ts && git commit -m "M7: scheduling, back-off, restore, ensureYears, removeAll"`

### Task 11: Theme and shared components
**Covers:** §8, ADR-020, DP §9, NFR-03, NFR-07, TC-M7-034, QA TC-M7-N12 (unit), P11 (reduced-motion CSS)
**Files:** Create `src/ui/ui.ts`, `Toast.svelte`, `ConfirmDialog.svelte`, `SyncChip.svelte`, `EmptyState.svelte`, `Pill.svelte`, `StepIndicator.svelte`, `ui.test.ts`; Modify `src/ui/theme.css`
**Interfaces:** Produces `esc(v: unknown): string`, `toast(text: string): void`, `confirmDialog(o: { title: string; body: string; confirmText: string; typeToConfirm?: string }): Promise<boolean>`, `applyTheme(t: 'light' | 'dark' | 'auto'): void`, `setTheme(v: 'light' | 'dark'): void`, `ic(name: string, size?: number): string`, and `SyncChip` props `{ status: Status }`
- [ ] **Step 1: Write the failing test** (`// @vitest-environment jsdom`)
```ts
it('TC-M7-034 / TC-M7-N12 esc', () => expect(esc(`<img src=x onerror=alert(1)>"'&`)).toBe('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;'));
it('confirmDialog typeToConfirm "DELETE" enables confirm only on exact input; Esc → false', ...);
it('SyncChip token → <button> "Tap to back up to Google Drive"; else role="status"', ...);
it('applyTheme("auto") + dark matchMedia → data-theme="dark"', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/ui/ui.test.ts` reports the module is not found.
- [ ] **Step 3: Implement** per §8. Copy the mockup CSS for the shell, `.side`, `.mini`, `.scrim`, `.sync`, pills, empty state, dialog and toast. Use the DP §9.3 reduced-motion rule. Clicking `SyncChip` calls `sync.now({interactive:true})`. Chart.js re-theming is left to M2 (ADR-009).
- [ ] **Step 4: Run, expect PASS:** same command, green.
- [ ] **Step 5: Commit:** `git add src/ui && git commit -m "M7: theme, esc, toast, confirmDialog, sync chip"`

### Task 12: Boot, guard, render, shell
**Covers:** §3.1–§3.5, §8.2, AUTH-03, AUTH-04, NFR-02, OP-M7-11, TC-M7-029, 119 (view), QA TC-M7-N08, N09, P01 (e2e), N03 (e2e), P06 (partial), P11 (drawer), N11 (partial)
**Files:** Modify `src/main.ts`, `src/App.svelte`; Create `src/main.test.ts`, `src/ui/Shell.svelte`, `src/ui/Placeholder.svelte`, `tests/e2e/M7-shell.spec.ts`
**Interfaces:** Consumes `onboardingStep`, `authState`, `signOut`, `sync.start`, `setLangLocal`, `applyTheme`. Produces `boot(): Promise<void>`, `go(route: string): void`, `render(): void`, `currentRoute(): string`, `guard(route: string, meta: Meta | null): string`, `onRender(fn: () => void): () => void` (missing from LLD §1, so add it there)
- [ ] **Step 1: Write the failing test**
```ts
it.each([ // [boot sub, step, route, auth user, expected]
  [null,'details','#tracker',null,'#login'], ['1','details','#dashboard',null,'#welcome'], ['1','income','#dashboard',null,'#welcome/income'],
  ['1','done','#login',null,'#dashboard'], ['1','done','#nonsense',null,'#dashboard'], ['1','done','#settings/details',null,'#settings/details'],
  [null,'details','#welcome',{ sub: '1' },'#welcome'],
])('TC-M7-029 / TC-M7-N08 / TC-M7-N09 guard %s %s %s → %s', ...);
```
```ts
// M7-shell.spec.ts: GIS fake as login.spec.ts; Drive fake = in-memory map behind the five URLs, meta onboarded;
// addInitScript sets paisaflow-boot {sub:'1', lang:'en', theme:'light'}
test('TC-M7-N09 no user: #tracker → #login', ...);  test('TC-M7-N08 onboarded: #nonsense → #dashboard', ...);
test('TC-M7-P01 mini-sidebar toggle → one PATCH meta; chip "Saved to Google Drive · just now"', ...);   // desktop
test('TC-M7-N03 silent token fails → chip button "Tap to back up to Google Drive"; click → saved', ...);
test('TC-M7-119 Drive prefs.lang "ta" → html lang="ta", nav "டாஷ்போர்டு"', ...);
test('TC-M7-P06 (partial) reload with googleapis aborted renders #dashboard from IndexedDB', ...);
test('TC-M7-P11 (drawer) 360 px: Menu opens, Esc closes, focus returns to Menu', ...);   // mobile
test('TC-M7-N11 (partial) no token in localStorage, no cookies, scripts only self + accounts.google.com', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx vitest run src/main.test.ts` reports `guard` is not exported, and `npx playwright test M7-shell` stays on `#tracker`.
- [ ] **Step 3: Implement** per §3.2–§3.5.
  - `boot()` runs only if `import.meta.env.MODE !== 'test'`. It registers `./sw.js?v=__APP_VERSION__`.
  - `render()` applies `meta.prefs` lang and theme when they change, with no toast.
  - `App.svelte` uses `{#key}` on lang and theme.
  - Routes without a view use `Placeholder`, which keeps the phase-1 "Signed in with Google" and "Sign out" (`shortcut:`), so `login.spec.ts` stays green.
  - `Shell` is shown only when the step is `done`. "Sign out" calls `signOut()` then `go('#login')`.
  - Wire `toast` and `render` into `setLang`.
- [ ] **Step 4: Run, expect PASS:** `npx vitest run src/main.test.ts` and `npx playwright test M7-shell login` are green on both projects.
- [ ] **Step 5: Commit:** `git add src/main.ts src/main.test.ts src/App.svelte src/ui/Shell.svelte src/ui/Placeholder.svelte src/i18n/translate.ts tests/e2e/M7-shell.spec.ts && git commit -m "M7: boot, route guard, app shell and drawer"`

### Task 13: PWA files and CSP check
**Covers:** §9.1–§9.3, HLD §7, ADR-005, ADR-020, ADR-021, OP-M7-9, QA TC-M7-P06, P09 (manual), N11 (CSP)
**Files:** Create `public/sw.js`, `public/manifest.webmanifest`; Modify `vite.config.ts` (`define: { __APP_VERSION__ }`, the build time), `index.html` (`<link rel="manifest" href="./manifest.webmanifest">`), `tests/e2e/M7-shell.spec.ts`
**Interfaces:** None (static files)
- [ ] **Step 1: Write the failing test**
```ts
test('manifest: name PaisaFlow, display standalone, theme_color #1240E0, background_color #F3F5FA', ...);
test('D-11 manifest icons 192, 512 and maskable 512 are served as image/png', ...);  // fetch each icon src relative to the manifest → 200, content-type image/png
test('sw.js served', ...);
test('TC-M7-N11 CSP meta: script-src only self + https://accounts.google.com/gsi/client; object-src none', ...);
```
- [ ] **Step 2: Run, expect FAIL:** `npx playwright test M7-shell -g manifest` gets a 404.
- [ ] **Step 3: Implement** per §9.1.
  - The cache name is `'paisaflow-' + ?v`. Precache `./`, `index.html` and the manifest; runtime-cache same-origin GETs; never touch cross-origin requests.
  - The manifest uses relative `start_url` `./#dashboard` and `scope` `./` (D-07).
  - Icons (D-11): create `public/icons/icon.svg` (white "₹" on a 135° `#0B2FB8 → #1240E0 → #3D7BFF` gradient, corner radius 12/38 of the size, as the mockup `.logo`); `scripts/make-icons.mjs` opens it in Playwright Chromium and screenshots `public/icons/icon-192.png`, `icon-512.png` and `icon-maskable-512.png` (maskable: mark scaled to the 80% safe zone on a full-bleed gradient). Run `node scripts/make-icons.mjs` once and commit the PNGs. The manifest lists all three (`purpose: "maskable"` on the last); `sw.js` precaches them (D-08). Fonts: system stack (D-11).
  - No `assetlinks.json`, `_headers` or `vercel.json` (ADR-021). `.nojekyll` already comes from `pages.yml`.
- [ ] **Step 4: Run, expect PASS:** `npx playwright test M7-shell`, green.
- [ ] **Step 5: Commit:** `git add public scripts/make-icons.mjs vite.config.ts index.html tests/e2e/M7-shell.spec.ts && git commit -m "M7: service worker and web manifest"`

### Task 14: Full-module verification
- [ ] `npm run check` must show 0 errors. `npm test` must be green. `npm run e2e` must pass both M7-shell and login, on desktop and mobile.
- [ ] Run `npm run build`, then check:
  - `dist/` has no `demo1234` and no `cdn.`, `unpkg` or `jsdelivr`.
  - `src` calls `localStorage.setItem` only for `paisaflow-boot`.
- [ ] Add `saveDevice`, `setLangLocal` and `onRender` to `Docs/LLD/M7-LLD.md` §1, then run `git commit -am "M7: LLD export list"`.

| QA case | Task | Test |
|---|---|---|
| TC-M7-P01 | 10, 12 | int "TC-M7-102 / TC-M7-P01"; e2e "TC-M7-P01" |
| TC-M7-P02 | 10 | int "TC-M7-113 / TC-M7-P02" |
| TC-M7-P03 | 9 | int "TC-M7-101 / TC-M7-P03" |
| TC-M7-P04 | 10, 12 | int "TC-M7-115 / TC-M7-P04"; skip-while-typing is in `render()` |
| TC-M7-P05 | 10 | int "TC-M7-116 / TC-M7-P05". The loan on screen is covered by M4. |
| TC-M7-P06 | 12, 13 | e2e "TC-M7-P06 (partial)". **Manual** TC-M7-205 for true offline, because the service worker does not run under the Vite dev server. |
| TC-M7-P07 | 7 | unit "TC-M7-032 / TC-M7-P07" |
| TC-M7-P08 | 7, 12 | unit `setLang` and e2e "TC-M7-119". **Manual** TC-M7-204 for all 6 languages across screens, which come in M1–M6. |
| TC-M7-P09 | 13 | **Manual** TC-M7-203. It needs a TWA on a device, and ADR-021 blocks `assetlinks`. |
| TC-M7-P10 | — | **Manual** TC-M7-205. It needs a cold start on a real phone over 4G. |
| TC-M7-P11 | 11, 12 | e2e "TC-M7-P11 (drawer)" and the reduced-motion CSS. **Manual** TC-M7-206 and 208 for the screen reader and the OS setting. |
| TC-M7-N01 | 10 | int "TC-M7-111 / TC-M7-N01" |
| TC-M7-N02 | 9 | int "TC-M7-110 / TC-M7-N02" |
| TC-M7-N03 | 9, 12 | int "TC-M7-107 / TC-M7-N03"; e2e "TC-M7-N03" |
| TC-M7-N04 | 9 | int "TC-M7-109 / TC-M7-N04" |
| TC-M7-N05 | 9 | int "TC-M7-105 / TC-M7-N05" |
| TC-M7-N06 | 10 | int "TC-M7-123 / TC-M7-N06" |
| TC-M7-N07 | 2 | unit "TC-M7-035 / TC-M7-N07". **Manual** TC-M7-202 for two real accounts. |
| TC-M7-N08 | 12 | unit TC-M7-029 and e2e "TC-M7-N08" |
| TC-M7-N09 | 12 | unit TC-M7-029 and e2e "TC-M7-N09" |
| TC-M7-N10 | 7 | unit "TC-M7-030 / TC-M7-N10" |
| TC-M7-N11 | 12, 13, 14 | e2e "TC-M7-N11" and the `dist` grep. **Manual** TC-M7-207 for DevTools CSP violations on the deployed site. |
| TC-M7-N12 | 11 | unit "TC-M7-034 / TC-M7-N12". Entering HTML in fields is tested on the screens that have those fields (M1, M4, M6). |

## Resolved Decisions

All open questions are answered in [Decisions.md](Decisions.md). Numbers match the original questions.

1. Relative paths `./sw.js`, `./#dashboard`, `./` (D-07).
2. Precache shell + icons, runtime-cache the rest, cache `paisaflow-<build time>` (D-08).
3. Add `jsdom` dev dependency; opt in per file (D-03).
4. Ship English keys; untranslated keys go to the Translation backlog (D-01).
5. System fonts; icons generated from the mockup mark in Task 13 (D-11).
6. M7 creates `onboarding.ts` (`onboardingStep`) and minimal `ensureToken`/`invalidateToken`; M1 completes them (D-04, D-12).
7. Helper functions live in `src/ui/ui.ts`; update M7-LLD §1 (D-13).
Also: `t(text, vars?, lang?)` for M5's PDF (D-14).

**Self-review:**
- **Coverage.** All 23 QA cases are mapped, and the manual ones give a reason. Test-Spec 001–043 and 101–123 each appear in a Covers line; 042 is partial and completed by M6 plan Task 1.
- **Gaps fixed.** These were missing exports: `saveDevice`, `setLangLocal` and `onRender` (all added to LLD §1 in Task 14). The `login.spec.ts` regression is avoided by `Placeholder`.
- **Types.** `MetaFile` and `EntriesFile` are shared by `fileSnapshot`, `applyMerged` and `mergeFile`. `SyncState` is reused as the `ensureYears` reason. Every §7 name is copied verbatim.
