// M7 local store (M7-LLD §4): the only writer (L4). IndexedDB `paisaflow-<sub>` + memory copies.
// Every write: stamp → one readwrite transaction (data, device, outbox) → memory → emit 'change'.
// Meta is read, changed and put inside that transaction, never built from the memory copy (it lags the commit).
import { META_FILE, SCHEMA, entriesFile, yearOfFile } from '../config.ts';
import { mergeOne, type MetaFile, type EntriesFile } from './sync.ts';

export interface Rec { id: string; updatedAt: number; deviceId: string; deleted: boolean }
export type Entry = Rec & {
  date: string; typeId?: string; kind?: string; catId?: string | null; amount: number; note?: string;
  fixedId?: string | null; person?: string | null; due?: string | null; status?: string | null; settledOn?: string | null;
};
type Stamped = { updatedAt?: number; deviceId?: string; deleted?: boolean };
export type Profile = Stamped & {
  sub?: string; email?: string; name?: string; picture?: string; job?: string; phoneCc?: string; phone?: string;
  monthlyIncome?: number; onboardedAt?: string;
};
export type Theme = 'light' | 'dark' | 'auto';
export type Prefs = Stamped & { lang?: string; theme?: Theme; currency?: string; miniSidebar?: boolean };
export type TypeRec = Rec & { name: string; kind: string; color?: string };
export type Category = Rec & { name: string; typeId: string; kind?: string; grp?: string | null; pct?: number; color?: string };
export type Fixed = Rec & { name: string; catId: string; amount: number; day: number; from: string; until: string | null; active: boolean };
export type Budget = Rec & { ym: string; salary: number; w: Record<string, number> };
export interface Meta {
  profile?: Profile; prefs?: Prefs; types: TypeRec[]; categories: Category[]; fixed: Fixed[]; budgets: Budget[];
  sync?: { lastWriter: string; writtenAt: number };
}
export type MetaList = 'types' | 'categories' | 'fixed' | 'budgets';
export interface Boot { sub: string | null; lang: string; theme: Theme }
export interface Device {
  deviceId: string; sub: string; fileIds: Record<string, string>; lastSync: Record<string, number>; lastPull: number; lastSeen: number;
}

const BOOT = 'paisaflow-boot';
const THEMES: Theme[] = ['light', 'dark', 'auto'];

// ---------- boot pointer (OP-M7-1): { sub, lang, theme } only, never a token ----------
export function getBoot(): Boot {
  try {
    const v = JSON.parse(localStorage.getItem(BOOT) ?? 'null');
    if (v && typeof v === 'object') {
      return { sub: typeof v.sub === 'string' ? v.sub : null, lang: typeof v.lang === 'string' ? v.lang : 'en',
        theme: THEMES.includes(v.theme) ? v.theme : 'auto' };
    }
  } catch { /* corrupt or unavailable → defaults (§10) */ }
  return { sub: null, lang: 'en', theme: 'auto' };
}

export function setBoot(p: Partial<Boot>): void {
  const b = { ...getBoot(), ...p };
  try { localStorage.setItem(BOOT, JSON.stringify({ sub: b.sub, lang: b.lang, theme: b.theme })); } catch { /* private mode */ }
}

export const clearBootSub = () => setBoot({ sub: null });

// ---------- database and memory copies ----------
let db: IDBDatabase | null = null;
let meta: Meta | null = null;
let device: Device | null = null;
const entries = new Map<string, Entry>();
const outbox = new Map<string, number>();
let counter = 0;
let version = 0;

type Ev = 'change' | 'versionchange';
const listeners: Record<Ev, Set<(src?: 'sync') => void>> = { change: new Set(), versionchange: new Set() };

export function on(ev: Ev, fn: (src?: 'sync') => void): () => void {
  listeners[ev].add(fn);
  return () => listeners[ev].delete(fn);
}

function emit(ev: Ev, src?: 'sync') {
  if (ev === 'change') version++;
  for (const fn of [...listeners[ev]]) fn(src);
}

const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

function tx(stores: string[], fn: (t: IDBTransaction) => void): Promise<void> {
  if (!db) return Promise.reject(new Error('Database not open'));
  const t = db.transaction(stores, 'readwrite');
  const done = new Promise<void>((res, rej) => {
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error ?? new Error('Transaction aborted'));
  });
  try {
    fn(t);
  } catch (e) { // e.g. a record without a key: abort so nothing already put in this transaction commits
    t.abort();
    return done.then(() => { throw e; }, () => { throw e; });
  }
  return done;
}

export async function open(sub: string): Promise<void> {
  if (db && device?.sub === sub) return;
  close();
  const r = indexedDB.open('paisaflow-' + sub, 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore('meta');
    d.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
    d.createObjectStore('outbox', { keyPath: 'file' }); // one row per file (LLD §4.3 queue)
    d.createObjectStore('device');
  };
  const conn = await req(r);
  const t = conn.transaction(['meta', 'entries', 'outbox', 'device'], 'readonly');
  const [m, es, ob, dev] = await Promise.all([
    req(t.objectStore('meta').get('meta')), req(t.objectStore('entries').getAll()),
    req(t.objectStore('outbox').getAll()), req(t.objectStore('device').get('device')),
  ]);
  db = conn;
  db.onversionchange = () => { close(); emit('versionchange'); };
  meta = (m as Meta | undefined) ?? null;
  for (const e of es as Entry[]) entries.set(e.id, e);
  for (const o of ob as { file: string; seq: number }[]) outbox.set(o.file, o.seq);
  counter = Math.max(0, ...outbox.values());
  device = (dev as Device | undefined) ?? null;
  if (!device) {
    device = { deviceId: 'd-' + crypto.randomUUID().slice(0, 8), sub, fileIds: {}, lastSync: {}, lastPull: 0, lastSeen: 0 };
    await tx(['device'], (t2) => t2.objectStore('device').put(device, 'device'));
  }
}

export function close(): void {
  db?.close();
  db = null;
  meta = null;
  device = null;
  entries.clear();
  outbox.clear();
}

export function destroy(sub: string): Promise<void> {
  if (device?.sub === sub) close();
  return new Promise((res, rej) => {
    const r = indexedDB.deleteDatabase('paisaflow-' + sub);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
    r.onblocked = () => setTimeout(res, 3000); // other tabs: delete completes when they close
  });
}

export const getMeta = (): Meta | null => meta;

export function getDevice(): Device {
  if (!device) throw new Error('Database not open');
  return device;
}

export async function saveDevice(p: Partial<Device>): Promise<void> {
  const d = { ...getDevice(), ...p };
  device = d; // before the await: concurrent calls each build on the latest, so none writes back a stale field
  await tx(['device'], (t) => t.objectStore('device').put(d, 'device'));
}

// ---------- stamping and writes (§4.2, §4.3) ----------

export const LISTS = ['types', 'categories', 'fixed', 'budgets'] as const; // meta's record lists
const emptyMeta = (): Meta => ({ types: [], categories: [], fixed: [], budgets: [] });
const fileOf = (e: { date: string }) => entriesFile(e.date.slice(0, 4));

// Monotonic per device: never below anything already seen or stamped (DP §6.7).
export function stamp<T extends object>(rec: T): T & { updatedAt: number; deviceId: string; deleted: boolean } {
  const d = getDevice();
  const now = Math.max(Date.now(), d.lastSeen + 1);
  d.lastSeen = now; // persisted by the caller's transaction
  return { ...rec, updatedAt: now, deviceId: d.deviceId, deleted: (rec as Stamped).deleted ?? false };
}

function queueIn(t: IDBTransaction, file: string) {
  const seq = ++counter;
  outbox.set(file, seq);
  t.objectStore('outbox').put({ file, seq });
}

// Read-modify-write of meta in one transaction. IndexedDB runs overlapping readwrite transactions in the order
// they were created, so each writer builds on the last committed meta and an aborted one leaves no trace.
// `change` returns null to leave meta alone; `rest` queues the transaction's other puts.
async function metaTx(stores: string[], change: (cur: Meta) => Meta | null, rest: (t: IDBTransaction) => void): Promise<Meta | null> {
  let next: Meta | null = null;
  let failed: unknown;
  await tx(['meta', ...stores], (t) => {
    rest(t);
    const s = t.objectStore('meta');
    const get = s.get('meta');
    get.onsuccess = () => {
      try {
        next = change((get.result as Meta | undefined) ?? emptyMeta());
        if (next) s.put(next, 'meta');
      } catch (e) { // e.g. a value IndexedDB cannot clone: nothing in this transaction may commit
        failed = e;
        t.abort();
      }
    };
  }).catch((e) => { throw failed ?? e; });
  if (next) meta = next;
  return next;
}

async function writeMeta(change: (cur: Meta) => Meta) {
  await metaTx(['device', 'outbox'], change, (t) => {
    t.objectStore('device').put(device, 'device');
    queueIn(t, META_FILE);
  });
  emit('change');
}

export const putProfile = (patch: Partial<Profile>) => {
  const s = stamp(patch);
  return writeMeta((m) => ({ ...m, profile: { ...m.profile, ...s } }));
};

export const putPrefs = (patch: Partial<Prefs>) => {
  const s = stamp(patch);
  return writeMeta((m) => ({ ...m, prefs: { ...m.prefs, ...s } }));
};

export function putRecord<L extends MetaList>(list: L, rec: Meta[L][number]): Promise<void> {
  const s = stamp(rec);
  return writeMeta((m) => ({ ...m, [list]: [...(m[list] as Rec[]).filter((r) => r.id !== s.id), s] }));
}

async function writeEntries(recs: Entry[]) {
  await tx(['entries', 'device', 'outbox'], (t) => {
    for (const r of recs) t.objectStore('entries').put(r);
    t.objectStore('device').put(device, 'device');
    for (const f of new Set(recs.map(fileOf))) queueIn(t, f);
  });
  for (const r of recs) entries.set(r.id, r);
  emit('change');
}

export const putEntry = (rec: Entry) => writeEntries([stamp(rec)]);

// M6 cascades (M6-LLD §5.2, §6): meta records and entries stamped and queued in one transaction, one change event.
export async function putMany(recs: { [L in MetaList]?: Meta[L][number][] }, es: Entry[] = []): Promise<void> {
  const adds = LISTS.map((k) => [k, (recs[k] ?? []).map((r) => stamp(r as Rec))] as const).filter(([, add]) => add.length);
  const ents = es.map(stamp);
  const change = (m: Meta) => {
    if (!adds.length) return null;
    const next: Meta = { ...m };
    for (const [k, add] of adds) {
      const ids = new Set(add.map((r) => r.id));
      (next[k] as Rec[]) = [...(next[k] as Rec[]).filter((r) => !ids.has(r.id)), ...add];
    }
    return next;
  };
  await metaTx(['entries', 'device', 'outbox'], change, (t) => {
    for (const r of ents) t.objectStore('entries').put(r);
    t.objectStore('device').put(device, 'device');
    if (adds.length) queueIn(t, META_FILE);
    for (const f of new Set(ents.map(fileOf))) queueIn(t, f);
  });
  for (const r of ents) entries.set(r.id, r);
  emit('change');
}

export async function deleteEntry(id: string): Promise<void> {
  const cur = entries.get(id);
  if (cur) await writeEntries([stamp({ ...cur, deleted: true })]);
}

// OP-M7-2: date moved to another year → tombstone old + copy under the caller's new id.
export function moveEntry(old: Entry, newRec: Entry): Promise<void> {
  const id = newRec.id && newRec.id !== old.id ? newRec.id : crypto.randomUUID();
  return writeEntries([stamp({ ...old, deleted: true }), stamp({ ...newRec, id, deleted: false })]);
}

// ADR-012: written as given (no stamp); any existing record, live or tombstone, wins.
export async function insertIfAbsent(rec: Entry): Promise<boolean> {
  if (entries.has(rec.id)) return false;
  let added = false;
  await tx(['entries', 'outbox'], (t) => {
    const s = t.objectStore('entries');
    s.get(rec.id).onsuccess = (e) => {
      if ((e.target as IDBRequest).result) return;
      added = true;
      s.put(rec);
      queueIn(t, fileOf(rec));
    };
  });
  if (!added) return false;
  entries.set(rec.id, rec);
  emit('change');
  return true;
}

export const getEntry = (id: string): Entry | undefined => entries.get(id);

export const entriesInYear = (y: number): Entry[] =>
  [...entries.values()].filter((e) => !e.deleted && e.date.startsWith(y + '-'));

export const queue = (file: string): Promise<void> => tx(['outbox'], (t) => queueIn(t, file));

export async function outboxFiles(): Promise<{ file: string; seq: number }[]> {
  return [...outbox].map(([file, seq]) => ({ file, seq })).sort((a, b) => a.seq - b.seq);
}

// Delete the row only if no write re-queued the file since the sync started (TC-M7-027).
export async function clearOutbox(file: string, seqAtStart: number | null): Promise<void> {
  if (seqAtStart == null || outbox.get(file) !== seqAtStart) return;
  await tx(['outbox'], (t) => t.objectStore('outbox').delete(file));
  if (outbox.get(file) === seqAtStart) outbox.delete(file);
}

// ---------- read API (§4.5) and sync helpers (§4.4) ----------
const byDateId = (a: Entry, b: Entry) => (a.date + a.id < b.date + b.id ? -1 : a.date + a.id > b.date + b.id ? 1 : 0);

export const entriesBetween = (from: string, to: string): Entry[] =>
  [...entries.values()].filter((e) => !e.deleted && e.date >= from && e.date <= to).sort(byDateId);

export function knownYears(): number[] {
  const ys = new Set<number>([new Date().getFullYear()]);
  for (const e of entries.values()) ys.add(+e.date.slice(0, 4));
  for (const n of Object.keys(device?.fileIds ?? {})) { const y = yearOfFile(n); if (y) ys.add(y); }
  return [...ys].sort((a, b) => a - b);
}

export const dataVersion = (): number => version;

export function fileSnapshot(name: string): MetaFile | EntriesFile | null {
  if (name === META_FILE) return meta ? { schema: SCHEMA, ...meta } : null;
  const year = yearOfFile(name);
  if (!year) return null;
  return { schema: SCHEMA, year, entries: [...entries.values()].filter((e) => e.date.startsWith(year + '-')) };
}

// Writes only records where the incoming one wins against the *current* stored record (TC-M7-028).
// Never stamps, never queues: callers that need an upload call queue(name) themselves.
export async function applyMerged(name: string, merged: MetaFile | EntriesFile): Promise<void> {
  const incoming: ({ updatedAt?: number } | undefined)[] = 'entries' in merged ? merged.entries
    : [merged.profile, merged.prefs, ...LISTS.flatMap((k) => (merged[k] ?? []) as Rec[])];
  const d = getDevice();
  // Before the await: a write made while this one is in flight must be stamped above what it merges over.
  d.lastSeen = incoming.reduce((max, r) => Math.max(max, r?.updatedAt ?? 0), d.lastSeen);
  const put: Entry[] = [];
  if ('entries' in merged) {
    for (const r of merged.entries) {
      const cur = entries.get(r.id);
      if (mergeOne(cur, r) !== cur) put.push(r);
    }
  }
  const change = (cur: Meta) => {
    if ('entries' in merged) return null;
    const m: Meta = { ...cur };
    let wrote = false;
    for (const k of ['profile', 'prefs'] as const) {
      if (merged[k] && mergeOne(m[k], merged[k]) !== m[k]) { (m[k] as unknown) = merged[k]; wrote = true; }
    }
    for (const k of LISTS) {
      const list = [...m[k]] as Rec[];
      for (const r of (merged[k] ?? []) as Rec[]) {
        const i = list.findIndex((x) => x.id === r.id);
        if (mergeOne(list[i], r) !== list[i]) { if (i < 0) list.push(r); else list[i] = r; wrote = true; }
      }
      (m[k] as Rec[]) = list;
    }
    return wrote ? m : null;
  };
  const next = await metaTx(['entries', 'device'], change, (t) => {
    for (const r of put) t.objectStore('entries').put(r);
    t.objectStore('device').put(d, 'device');
  });
  for (const r of put) entries.set(r.id, r);
  if (next || put.length) emit('change', 'sync');
}
