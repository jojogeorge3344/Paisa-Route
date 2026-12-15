// M7 sync (M7-LLD §6). Merge rules are pure (record-level last-writer-wins + tombstones, ADR-018).
import { BACKOFF_MS, DEBOUNCE_MS, META_FILE, PULL_MS, SCHEMA, SEED_IDS, TOMBSTONE_TTL_MS, entriesFile, yearOfFile } from '../config.ts';
import * as local from './local.ts';
import { LISTS } from './local.ts';
import type { Entry, Meta, Rec } from './local.ts';
import * as drive from './drive.ts';
import { DriveError } from './drive.ts';
import { ensureToken, invalidateToken } from '../auth/google.ts';
import { t, relTime } from '../i18n/translate.ts';

export class SchemaError extends Error {}
export type MetaFile = { schema: number } & Meta;
export type EntriesFile = { schema: number; year: number; entries: Entry[] };

export function mergeOne<T extends { updatedAt?: number; deviceId?: string }>(a: T | null | undefined, b: T | null | undefined): T | null | undefined {
  if (!a) return b;
  if (!b) return a;
  if ((a.updatedAt ?? 0) !== (b.updatedAt ?? 0)) return (a.updatedAt ?? 0) > (b.updatedAt ?? 0) ? a : b;
  return (a.deviceId ?? '') >= (b.deviceId ?? '') ? a : b;
}

// Remote records without a string id are dropped (input validation of Drive data).
export function merge<T extends Rec>(local: T[], remote: unknown[]): T[] {
  const byId = new Map<string, T>();
  for (const r of [...local, ...remote] as T[]) {
    if (r && typeof r === 'object' && typeof r.id === 'string') byId.set(r.id, mergeOne(byId.get(r.id), r)!);
  }
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const keep = (id: string) => SEED_IDS.has(id) || id.startsWith('b-') || id.startsWith('e-fix-'); // R-M7-2

export const purge = <T extends Rec>(list: T[], now: number): T[] =>
  list.filter((r) => !(r.deleted && r.updatedAt < now - TOMBSTONE_TTL_MS && !keep(r.id)));


export function mergeFile<F extends MetaFile | EntriesFile>(local: F, remote: F | null, now = Date.now()): F {
  if (remote == null) return local;
  if (remote.schema > SCHEMA) throw new SchemaError(`schema ${remote.schema}`); // OP-M7-4: never overwrite a newer format
  if ('entries' in local) {
    const r = remote as EntriesFile;
    return { ...local, entries: purge(merge(local.entries ?? [], Array.isArray(r.entries) ? r.entries : []), now) };
  }
  const l = local as MetaFile, r = remote as MetaFile;
  const out: MetaFile = { ...l, profile: mergeOne(l.profile, r.profile) ?? undefined, prefs: mergeOne(l.prefs, r.prefs) ?? undefined, sync: r.sync };
  for (const k of LISTS) (out[k] as Rec[]) = purge(merge<Rec>(l[k] ?? [], Array.isArray(r[k]) ? r[k] : []), now);
  return out as F;
}

// Key-sorted JSON (mockup canon): identical data is not re-sent (FRD §10.3).
export const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o: Record<string, unknown>, key) => ((o[key] = x[key]), o), {})
    : x));

// ---------- runtime: pull → merge → push per file (§6.6–§6.10). No top-level calls (local ↔ sync cycle). ----------
export type SyncState = 'saved' | 'saving' | 'offline' | 'token' | 'failed' | 'quota';
export interface Status { state: SyncState; lastOk: number | null; pending: number; attempt: number }

let st: Status = { state: 'saved', lastOk: null, pending: 0, attempt: 0 };
const statusFns = new Set<(s: Status) => void>();
let started = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

export const status = (): Status => st;

export function on(_ev: 'status', fn: (s: Status) => void): () => void {
  statusFns.add(fn);
  return () => statusFns.delete(fn);
}

function setState(state: SyncState, patch: Partial<Status> = {}) {
  st = { ...st, ...patch, state };
  for (const fn of [...statusFns]) fn(st);
}

export function chipText(s: Status, lang?: string): string {
  const x = (k: string) => t(k, {}, lang);
  switch (s.state) {
    case 'saved': return s.lastOk == null ? x('Saved to Google Drive') : `${x('Saved to Google Drive')} · ${relTime(s.lastOk)}`;
    case 'saving': return x('Saving…');
    case 'offline': return x('Offline: changes saved on this phone');
    case 'token': return x('Tap to back up to Google Drive');
    case 'failed': return x('Backup failed, retrying');
    case 'quota': return x('Your Google Drive is full; backup paused');
  }
}

type Ctx = { token: string; renewed: boolean; sub: string; listed?: { id: string; name: string }[]; more?: string[] };

// A run can outlive sign-out: it must not write into, or borrow the token of, another account.
const sameAccount = (sub: string) => { try { return local.getDevice().sub === sub; } catch { return false; } };
function check(ctx: Ctx) { if (!sameAccount(ctx.sub)) throw new Error('account changed'); }

const getToken = (interactive: boolean) => ensureToken({ interactive }).catch(() => null);

// 401 → invalidate, renew silently once, retry the call once (§6.8).
async function call<T>(ctx: Ctx, fn: (token: string) => Promise<T>): Promise<T> {
  try {
    return await fn(ctx.token);
  } catch (e) {
    if (!(e instanceof DriveError) || e.status !== 401 || ctx.renewed) throw e;
    check(ctx);
    ctx.renewed = true;
    invalidateToken();
    const tok = await getToken(false);
    check(ctx);
    if (!tok) throw e;
    ctx.token = tok;
    return fn(tok);
  }
}

// One list() per run caches every PaisaFlow file id (smallest id per name, so devices agree).
async function listFiles(ctx: Ctx) {
  if (!ctx.listed) {
    ctx.listed = (await call(ctx, (tok) => drive.list(tok))).filter((f) => f.name.startsWith('paisaflow-'));
    const ids: Record<string, string> = {};
    for (const f of [...ctx.listed].sort((a, b) => (a.id < b.id ? 1 : -1))) ids[f.name] = f.id;
    check(ctx);
    await local.saveDevice({ fileIds: ids });
    // Empty Drive but data on this device (first sync after the move to the Paisa Route folder): upload every file once.
    // Intentional: this also restores a folder the user trashed by mistake, but it equally brings back data deleted on purpose
    // from another device ("Delete my data" there), so the privacy page says to sign out other devices first.
    if (!ctx.listed.length && ctx.more && local.fileSnapshot(META_FILE)) {
      for (const n of [META_FILE, ...local.knownYears().map(entriesFile)]) if (!ctx.more.includes(n)) ctx.more.push(n);
    }
  }
  return ctx.listed;
}

async function resolveIds(name: string, ctx: Ctx): Promise<string[]> {
  const cached = local.getDevice().fileIds[name];
  if (cached && !ctx.listed) return [cached];
  return (await listFiles(ctx)).filter((f) => f.name === name).map((f) => f.id).sort();
}

const emptyFile = (name: string): MetaFile | EntriesFile => name === META_FILE
  ? { schema: SCHEMA, types: [], categories: [], fixed: [], budgets: [] }
  : { schema: SCHEMA, year: yearOfFile(name)!, entries: [] };

const withoutSync = (f: MetaFile | EntriesFile) => ({ ...f, sync: undefined });

async function syncOne(name: string, ctx: Ctx, retry404 = true): Promise<void> {
  try {
    check(ctx);
    const seq0 = (await local.outboxFiles()).find((o) => o.file === name)?.seq ?? null;
    const ids = await resolveIds(name, ctx);
    let remote: MetaFile | EntriesFile | null = null;
    for (const id of ids) {
      const d = await call(ctx, (tok) => drive.download(tok, id));
      if (!d || typeof d !== 'object') throw new DriveError(500, 'invalidJson');
      remote = mergeFile(remote ?? emptyFile(name), d as MetaFile | EntriesFile); // duplicates folded; SchemaError on a newer format
    }
    check(ctx);
    const snap = local.fileSnapshot(name);
    const merged = mergeFile(snap ?? emptyFile(name), remote);
    await local.applyMerged(name, merged); // rejects → nothing uploaded (§10)
    // Nothing onboarded yet (ADR-008) or nothing to say: never upload an empty file.
    const empty = !snap || ('entries' in merged && !merged.entries.length && !remote);
    check(ctx);
    if (!empty && (!remote || ids.length > 1 || canon(withoutSync(merged)) !== canon(withoutSync(remote)))) {
      const out = { ...merged, sync: { lastWriter: local.getDevice().deviceId, writtenAt: Date.now() } };
      if (!ids.length) {
        const { id } = await call(ctx, (tok) => drive.create(tok, name, out));
        check(ctx);
        await local.saveDevice({ fileIds: { ...local.getDevice().fileIds, [name]: id } });
      } else await call(ctx, (tok) => drive.update(tok, ids[0], out));
    }
    for (const id of ids.slice(1)) {
      await call(ctx, (tok) => drive.remove(tok, id)).catch((e) => { if (!(e instanceof DriveError && e.status === 404)) throw e; });
    }
    check(ctx);
    if (ids.length > 1) await local.saveDevice({ fileIds: { ...local.getDevice().fileIds, [name]: ids[0] } });
    check(ctx);
    await local.clearOutbox(name, seq0);
    check(ctx);
    await local.saveDevice({ lastSync: { ...local.getDevice().lastSync, [name]: Date.now() } });
  } catch (e) {
    // Cached id gone (user deleted app data): list again once and re-upload the local copy (§6.7).
    if (!(retry404 && e instanceof DriveError && e.status === 404)) throw e;
    check(ctx);
    const { [name]: _gone, ...rest } = local.getDevice().fileIds;
    await local.saveDevice({ fileIds: rest });
    ctx.listed = undefined;
    ctx.listed = await listFiles(ctx);
    return syncOne(name, ctx, false);
  }
}

// Returns true when the error should be retried with back-off.
function fail(e: unknown): boolean {
  if (e instanceof DriveError) {
    if (e.status === 0 && !navigator.onLine) return setState('offline'), false;
    if (e.status === 401) return setState('token'), false;
    if (e.status === 403 && e.reason === 'storageQuotaExceeded') return setState('quota'), false;
    if (e.status === 403 && e.reason !== 'userRateLimitExceeded' && e.reason !== 'rateLimitExceeded') return setState('token'), false;
  }
  setState('failed');
  return true;
}

let running: Promise<void> | null = null;
const again = new Set<string>();
let againInteractive = false;
let generation = 0; // bumped by stop(): a detached run takes no more files and leaves the newer run alone

// Single-flight: files asked for during a run are synced when it ends; one token per run; files one at a time.
function run(files: string[], interactive = false): Promise<void> {
  for (const f of files) again.add(f);
  againInteractive ||= interactive;
  if (running) return running;
  const mine = generation;
  running = (async () => {
    try {
      while (mine === generation && again.size) {
        const fs = [...again], ia = againInteractive;
        again.clear();
        againInteractive = false;
        await runOnce(fs, ia, mine);
      }
    } finally {
      if (mine === generation) running = null;
    }
  })();
  return running;
}

async function runOnce(files: string[], interactive: boolean, mine: number) {
  if (!navigator.onLine) return setState('offline', { pending: (await local.outboxFiles()).length });
  const sub = local.getDevice().sub;
  const token = await getToken(interactive);
  const detached = () => mine !== generation || !sameAccount(sub);
  if (!token) return detached() ? undefined : setState('token', { pending: (await local.outboxFiles()).length });
  if (detached()) return;
  setState('saving');
  const todo = [...files];
  const ctx: Ctx = { token, renewed: false, sub, more: todo };
  try {
    for (let i = 0; i < todo.length; i++) { // listFiles may append the files a new folder still lacks
      if (mine !== generation) return;
      await syncOne(todo[i], ctx);
    }
    if (detached()) return;
    clearTimeout(retryTimer);
    const left = await local.outboxFiles();
    for (const o of left) if (todo.includes(o.file)) again.add(o.file); // edited during the run (TC-M7-027)
    setState('saved', { lastOk: Date.now(), attempt: 0, pending: left.length });
  } catch (e) {
    if (detached()) return;
    if (fail(e)) backoff(todo);
    setState(st.state, { pending: (await local.outboxFiles()).length });
  }
}

function backoff(files: string[]) {
  const delay = BACKOFF_MS[Math.min(st.attempt, BACKOFF_MS.length - 1)];
  st = { ...st, attempt: st.attempt + 1 };
  if (!started) return;
  clearTimeout(retryTimer);
  retryTimer = setTimeout(async () => run([...files, ...(await local.outboxFiles()).map((o) => o.file)]), delay);
}

export function syncFile(name: string, opts: { interactive: boolean }): Promise<void> {
  return run([name], opts.interactive);
}

// ---------- triggers (§6.9) ----------
let debounce: ReturnType<typeof setTimeout> | undefined;
let pullTimer: ReturnType<typeof setInterval> | undefined;
const offs: (() => void)[] = [];

const outboxNames = async () => (await local.outboxFiles()).map((o) => o.file);
const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

// Meta + current year (+ previous year in January) (DP §6.4).
function pullFiles() {
  const d = new Date(), y = d.getFullYear();
  return [META_FILE, entriesFile(y), ...(d.getMonth() === 0 ? [entriesFile(y - 1)] : [])];
}

async function pull(interactive = false) {
  await local.saveDevice({ lastPull: Date.now() }).catch(() => {});
  return run([...pullFiles(), ...(await outboxNames())], interactive);
}

function listen(target: EventTarget | undefined, ev: string, fn: () => void) {
  target?.addEventListener(ev, fn);
  offs.push(() => target?.removeEventListener(ev, fn));
}

export function start(): void {
  if (started) return;
  started = true;
  const times = Object.values(local.getDevice().lastSync);
  st = { ...st, attempt: 0, lastOk: times.length ? Math.max(...times) : st.lastOk };
  offs.push(local.on('change', (src) => { if (src !== 'sync') schedule(); }), local.on('versionchange', stop));
  const win = typeof window === 'undefined' ? undefined : window;
  listen(win, 'online', async () => {
    st = { ...st, attempt: 0 };
    clearTimeout(retryTimer);
    const fs = await outboxNames();
    if (fs.length) await run(fs);
    else setState('saved');
  });
  listen(win, 'offline', () => { clearTimeout(debounce); clearTimeout(retryTimer); setState('offline'); });
  listen(typeof document === 'undefined' ? undefined : document, 'visibilitychange', async () => {
    if (!visible()) { const fs = await outboxNames(); if (fs.length) await run(fs); } // push now, no debounce
    else if (Date.now() - local.getDevice().lastPull > PULL_MS) await pull(); // OP-M7-8
  });
  pullTimer = setInterval(() => { if (visible()) void pull(); }, PULL_MS);
  void pull();
}

// Resolves once the run in flight has settled (ADR-017 step 3: wait for the upload in flight); never rejects.
export function stop(): Promise<void> {
  started = false;
  clearTimeout(retryTimer);
  clearTimeout(debounce);
  clearInterval(pullTimer);
  offs.splice(0).forEach((off) => off());
  again.clear();
  const run = running;
  running = null; // the next run starts even while this one is still waiting for Drive
  generation++;
  return run ? run.catch(() => {}) : Promise.resolve();
}

export function schedule(): void {
  clearTimeout(debounce);
  if (!navigator.onLine) return setState('offline');
  debounce = setTimeout(async () => run(await outboxNames()), DEBOUNCE_MS);
}

export async function now(opts: { interactive?: boolean } = {}): Promise<void> {
  st = { ...st, attempt: 0 };
  clearTimeout(retryTimer);
  return pull(!!opts.interactive);
}

// M1 first run on a device: rejects on any token/list/meta failure, {found:false} only after a good list (ADR-008).
export async function restore(): Promise<{ found: boolean }> {
  if (!navigator.onLine) throw new DriveError(0, 'network');
  const sub = local.getDevice().sub;
  const token = await getToken(false);
  if (!token) throw new DriveError(0, 'network');
  const ctx: Ctx = { token, renewed: false, sub };
  const files = await listFiles(ctx);
  if (!files.some((f) => f.name === META_FILE)) return { found: false };
  await syncOne(META_FILE, ctx);
  const years = [...new Set(files.map((f) => yearOfFile(f.name)).filter((y): y is number => !!y))].sort((a, b) => b - a);
  for (const y of years) await syncOne(entriesFile(y), ctx).catch(() => {}); // a missed year loads later via ensureYears
  if (sameAccount(sub)) setState('saved', { lastOk: Date.now(), attempt: 0 });
  return { found: true };
}

// M5: load older years on demand. Never throws.
export async function ensureYears(years: number[]): Promise<{ ok: boolean; missing: number[]; reason: SyncState | null }> {
  const known = local.knownYears();
  const synced = () => local.getDevice().lastSync;
  const need = years.filter((y) => !synced()[entriesFile(y)] && known.includes(y));
  if (need.length) await run(need.map(entriesFile)).catch(() => {});
  const missing = need.filter((y) => !synced()[entriesFile(y)]);
  return { ok: !missing.length, missing, reason: missing.length ? st.state : null };
}

// M6 Delete my data: every file in the Paisa Route folder (other devices' too), then the folder; 404 counts as removed. Caller stops sync first.
export async function removeAll(opts: { interactive?: boolean } = {}): Promise<void> {
  if (!navigator.onLine) throw new DriveError(0, 'network');
  const sub = local.getDevice().sub;
  const token = await getToken(!!opts.interactive);
  if (!token) throw new DriveError(401, 'authError');
  const ctx: Ctx = { token, renewed: false, sub };
  for (const f of await call(ctx, (tok) => drive.list(tok))) {
    await call(ctx, (tok) => drive.remove(tok, f.id)).catch((e) => { if (!(e instanceof DriveError && e.status === 404)) throw e; });
  }
  await call(ctx, (tok) => drive.removeFolders(tok)); // the folder too; this also removes anything the user put in it
  check(ctx);
  await local.saveDevice({ fileIds: {} });
}
