// M6 backup file, restore and Delete my data (M6-LLD §4, ADR-016, ADR-017).
// Pure (L2): every store, sync and auth call is injected by the caller.
import type { Entry, Meta } from '../store/local.ts';
import { isRealDate } from './entries.ts';
import { pad } from './fixed.ts';

export interface BackupData { meta: Omit<Meta, 'sync'>; entries: Entry[]; exportedAt: string }
type Counts = { entries: number; fixed: number; categories: number; types: number; budgets: number };

// §4.1: tombstones included so a restore also carries the deletions.
export function buildBackup(meta: Meta, entries: Entry[], account: { sub: string; email: string }, now: Date): string {
  const { sync: _drop, ...m } = meta;
  return JSON.stringify({ app: 'PaisaFlow', kind: 'backup', schema: 1, exportedAt: now.toISOString(), sub: account.sub, email: account.email, meta: m, entries });
}

// §4.2: letters, digits, spaces and hyphens only (FRD §8.2); local date.
export const backupFileName = (d: Date): string => `PaisaFlow backup ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;

const NOT_BACKUP = 'This file is not a PaisaFlow backup';
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const validRecord = (r: unknown): r is Record<string, unknown> =>
  isObj(r) && typeof r.id === 'string' && r.id !== '' && Number.isFinite(r.updatedAt);
// D-29: a tombstone still needs a real date, else no year file can hold it.
const validEntry = (e: unknown): e is Entry => validRecord(e) && typeof e.date === 'string' && isRealDate(e.date)
  && (e.deleted === true || (Number.isInteger(e.amount) && (e.amount as number) > 0 && typeof e.catId === 'string'));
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
    types: keep(m.types, validRecord), categories: keep(m.categories, validRecord), fixed: keep(m.fixed, validRecord), budgets: keep(m.budgets, validRecord),
  } as Omit<Meta, 'sync'>;
  const entries = keep<Entry>(obj.entries, validEntry);
  const counts = { entries: entries.filter((e) => !e.deleted).length, fixed: meta.fixed.length, categories: meta.categories.length,
    types: meta.types.length, budgets: meta.budgets.length };
  return { ok: true, data: { meta, entries, exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '' }, counts, skipped };
}
