// M6 backup file, restore and Delete my data (M6-LLD §4, ADR-016, ADR-017).
// Pure (L2): every store, sync and auth call is injected by the caller.
import type { Entry, Meta } from '../store/local.ts';
import type { EntriesFile, MetaFile } from '../store/sync.ts';
import { META_FILE, SCHEMA, entriesFile } from '../config.ts';
import { isRealDate } from './entries.ts';

export interface BackupData { meta: Omit<Meta, 'sync'>; entries: Entry[]; exportedAt: string }
type Counts = { entries: number; fixed: number; categories: number; types: number; budgets: number };

// §4.1: tombstones included so a restore also carries the deletions.
export function buildBackup(meta: Meta, entries: Entry[], account: { sub: string; email: string }, now: Date): string {
  const { sync: _drop, ...m } = meta;
  return JSON.stringify({ app: 'PaisaFlow', kind: 'backup', schema: 1, exportedAt: now.toISOString(), sub: account.sub, email: account.email, meta: m, entries });
}

const pad = (n: number) => String(n).padStart(2, '0'); // not fixed.ts: it imports the store (L2)

// §4.2: letters, digits, spaces and hyphens only (FRD §8.2); local date.
export const backupFileName = (d: Date): string => `PaisaFlow backup ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;

const NOT_BACKUP = 'This file is not a PaisaFlow backup';
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const validRecord = (r: unknown): r is Record<string, unknown> =>
  isObj(r) && typeof r.id === 'string' && r.id !== '' && Number.isFinite(r.updatedAt);
// D-29: a tombstone still needs a real date, else no year file can hold it.
const validEntry = (e: unknown): e is Entry => validRecord(e) && typeof e.date === 'string' && isRealDate(e.date)
  && (e.deleted === true || (Number.isInteger(e.amount) && (e.amount as number) > 0 && typeof e.catId === 'string'));
// Live types/categories/fixed need a string name (liveDup trims it); fixed also a whole positive amount.
const validNamed = (r: unknown): r is Record<string, unknown> => validRecord(r) && (r.deleted === true || typeof r.name === 'string');
const validFixed = (r: unknown) => validNamed(r) && (r.deleted === true || (Number.isInteger(r.amount) && (r.amount as number) > 0));
const stampedObj = (v: unknown) => (isObj(v) && Number.isFinite(v.updatedAt) ? v : undefined);

// §4.3: untrusted input. A list that is not an array counts as []; invalid records are skipped and counted.
export function parseBackup(text: string, sub: string):
  | { ok: true; data: BackupData; counts: Counts; skipped: number }
  | { ok: false; msg: string } {
  let obj: unknown;
  try { obj = JSON.parse(text); } catch { return { ok: false, msg: NOT_BACKUP }; }
  if (!isObj(obj) || obj.app !== 'PaisaFlow' || obj.kind !== 'backup' || obj.schema !== 1 || !isObj(obj.meta) || !Array.isArray(obj.entries))
    return { ok: false, msg: NOT_BACKUP };
  if (obj.sub !== sub) return { ok: false, msg: 'This backup belongs to a different Google account' };
  let skipped = 0;
  const keep = <T>(list: unknown, ok: (r: unknown) => boolean): T[] => {
    const arr = Array.isArray(list) ? list : [];
    const out = arr.filter(ok);
    skipped += arr.length - out.length;
    return out as T[];
  };
  const m = obj.meta;
  const meta = {
    profile: stampedObj(m.profile), prefs: stampedObj(m.prefs),
    types: keep(m.types, validNamed), categories: keep(m.categories, validNamed), fixed: keep(m.fixed, validFixed), budgets: keep(m.budgets, validRecord),
  } as Omit<Meta, 'sync'>;
  const entries = keep<Entry>(obj.entries, validEntry);
  const counts = { entries: entries.filter((e) => !e.deleted).length, fixed: meta.fixed.length, categories: meta.categories.length,
    types: meta.types.length, budgets: meta.budgets.length };
  return { ok: true, data: { meta, entries, exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '' }, counts, skipped };
}

type RestoreLocal = Pick<typeof import('../store/local.ts'), 'applyMerged' | 'fileSnapshot' | 'getEntry' | 'queue'>;
type RestoreSync = Pick<typeof import('../store/sync.ts'), 'mergeFile' | 'mergeOne' | 'canon'>;

// §4.4: merge, never restamp (applyMerged keeps each record's own updatedAt), so it is idempotent; then queue for upload.
export async function restoreBackup(data: BackupData, local: RestoreLocal, sync: RestoreSync): Promise<{ entries: number; files: string[] }> {
  const files = [META_FILE];
  const cur = (local.fileSnapshot(META_FILE) as MetaFile | null) ?? { schema: SCHEMA, types: [], categories: [], fixed: [], budgets: [] };
  await local.applyMerged(META_FILE, sync.mergeFile(cur, { schema: SCHEMA, ...data.meta }));
  const byYear = new Map<number, Entry[]>();
  for (const e of data.entries) if (typeof e.date === 'string' && isRealDate(e.date)) byYear.set(+e.date.slice(0, 4), [...(byYear.get(+e.date.slice(0, 4)) ?? []), e]);
  let n = 0;
  for (const [y, list] of [...byYear].sort((a, b) => a[0] - b[0])) {
    const f = entriesFile(y);
    const won = list.filter((e) => { const c = local.getEntry(e.id); return sync.mergeOne(c, e) === e && (!c || sync.canon(c) !== sync.canon(e)); });
    n += won.filter((e) => !e.deleted).length;
    await local.applyMerged(f, sync.mergeFile(local.fileSnapshot(f) as EntriesFile, { schema: SCHEMA, year: y, entries: list }));
    if (won.length) files.push(f);
  }
  for (const f of files) await local.queue(f); // applyMerged does not queue
  return { entries: n, files };
}

export const DRIVE_FAIL = 'Could not delete your Google Drive copy. Check your connection and try again.';
export interface DeleteDeps {
  sync: { stop(): Promise<void> | void; start(): void; removeAll(): Promise<void> };
  // the real zero-arg auth.revoke() is assignable
  auth: { ensureToken(o: { interactive: boolean }): Promise<string | null>; revoke(token: string): Promise<void> };
  local: { destroy(sub: string): Promise<void>; clearBootSub(): void };
  sub: string;
}

// §4.5 (ADR-017; LLD order: clearBootSub before revoke). Call straight from the tap: ensureToken starts before any await.
export function deleteMyData(d: DeleteDeps): Promise<{ ok: true } | { ok: false; step: 'token' | 'drive' | 'local'; msg: string }> {
  const tokenP = d.auth.ensureToken({ interactive: true }).catch(() => null);
  return (async () => {
    const token = await tokenP;
    if (!token) return { ok: false, step: 'token', msg: DRIVE_FAIL } as const; // nothing stopped or deleted
    await d.sync.stop(); // waits for an upload in flight
    try { await d.sync.removeAll(); } catch { d.sync.start(); return { ok: false, step: 'drive', msg: DRIVE_FAIL } as const; }
    try { await d.local.destroy(d.sub); } catch (e) { return { ok: false, step: 'local', msg: e instanceof Error ? e.message : String(e) } as const; }
    d.local.clearBootSub();
    await d.auth.revoke(token).catch(() => {});
    return { ok: true } as const;
  })();
}
