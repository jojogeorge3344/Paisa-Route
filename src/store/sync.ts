// M7 sync (M7-LLD §6). Merge rules are pure (record-level last-writer-wins + tombstones, ADR-018).
import { SCHEMA, SEED_IDS, TOMBSTONE_TTL_MS } from '../config.ts';
import type { Entry, Meta, Rec } from './local.ts';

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

const LISTS = ['types', 'categories', 'fixed', 'budgets'] as const;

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
