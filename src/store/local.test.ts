// M7 local store tests: fake-indexeddb, Map-backed localStorage, today fixed at 2026-12-13.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type Local = typeof import('./local.ts');
let local: Local;
// fake-indexeddb schedules events with setImmediate, which the fake timers leave real
const tick = () => new Promise<void>((r) => (globalThis as unknown as { setImmediate: (f: () => void) => void }).setImmediate(r));
const NOW = new Date(2026, 11, 13, 12, 0, 0).getTime();

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', memStorage());
  vi.resetModules();
  local = await import('./local.ts');
});
afterEach(() => { local.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('boot pointer', () => {
  it('Review Focus 5: corrupt boot → defaults', () => {
    localStorage.setItem('paisaflow-boot', '{');
    expect(local.getBoot()).toEqual({ sub: null, lang: 'en', theme: 'auto' });
  });

  it('setBoot merges; clearBootSub keeps lang, theme (WF-07)', () => {
    local.setBoot({ sub: '1', lang: 'ml' });
    local.setBoot({ theme: 'dark' });
    expect(local.getBoot()).toEqual({ sub: '1', lang: 'ml', theme: 'dark' });
    local.clearBootSub();
    expect(local.getBoot()).toEqual({ sub: null, lang: 'ml', theme: 'dark' });
    expect(Object.keys(JSON.parse(localStorage.getItem('paisaflow-boot')!))).toEqual(['sub', 'lang', 'theme']);
  });
});

describe('per-account database', () => {
  it('first open creates device /^d-[0-9a-f]{8}$/ and keeps it after reopen', async () => {
    await local.open('A');
    const d = local.getDevice();
    expect(d.deviceId).toMatch(/^d-[0-9a-f]{8}$/);
    expect(d).toMatchObject({ sub: 'A', fileIds: {}, lastSync: {}, lastPull: 0, lastSeen: 0 });
    expect(local.getMeta()).toBeNull();
    local.close();
    await local.open('A');
    expect(local.getDevice().deviceId).toBe(d.deviceId);
  });

  it('TC-M7-035 / TC-M7-N07 open(A), open(B): paisaflow-A and paisaflow-B, A data not visible in B', async () => {
    await local.open('A');
    await local.saveDevice({ fileIds: { 'paisaflow-meta.json': 'x1' } });
    const a = local.getDevice().deviceId;
    await local.open('B');
    expect(local.getDevice().fileIds).toEqual({});
    expect(local.getDevice().deviceId).not.toBe(a);
    const names = (await indexedDB.databases()).map((d) => d.name).sort();
    expect(names).toEqual(['paisaflow-A', 'paisaflow-B']);
    await local.open('A');
    expect(local.getDevice().fileIds).toEqual({ 'paisaflow-meta.json': 'x1' });
  });

  it('TC-M7-039 (local) other connection deletes db → versionchange emitted, connection closed', async () => {
    await local.open('A');
    const fn = vi.fn();
    local.on('versionchange', fn);
    await new Promise<void>((res, rej) => {
      const r = indexedDB.deleteDatabase('paisaflow-A');
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
    expect(fn).toHaveBeenCalledOnce();
    expect(local.getMeta()).toBeNull();
  });

  it('TC-M7-040 destroy with a blocking connection resolves ≤ 3 s', async () => {
    await new Promise<void>((res) => { const r = indexedDB.open('paisaflow-Z', 1); r.onsuccess = () => res(); }); // other tab, no onversionchange
    const p = local.destroy('Z');
    for (let i = 0; i < 10; i++) await tick(); // let onblocked fire
    await vi.advanceTimersByTimeAsync(3000);
    await expect(p).resolves.toBeUndefined();
  });
});

const ent = (id: string, date: string, extra: Partial<import('./local.ts').Entry> = {}) =>
  ({ id, date, amount: 100, typeId: 't-exp', kind: 'expense', catId: 'c-food', updatedAt: 0, deviceId: '', deleted: false, ...extra });
const fix = (id: string, updatedAt: number) => ent(id, '2026-12-05', { updatedAt, deviceId: 'd-x', fixedId: 'f-1' });

describe('stamping and writes', () => {
  beforeEach(async () => { await local.open('A'); });

  it('TC-M7-009 lastSeen 2000, now 1500 → 2001 then 2002; lastSeen persisted after reopen', async () => {
    await local.saveDevice({ lastSeen: 2000 });
    vi.setSystemTime(1500);
    await local.putEntry(ent('e-1', '2026-12-01'));
    await local.putEntry(ent('e-2', '2026-12-02'));
    expect([local.getEntry('e-1')!.updatedAt, local.getEntry('e-2')!.updatedAt]).toEqual([2001, 2002]);
    local.close();
    await local.open('A');
    expect(local.getDevice().lastSeen).toBe(2002);
    expect(local.getEntry('e-2')!.updatedAt).toBe(2002);
  });

  it('concurrent saveDevice calls keep both fields, in memory and after reopen', async () => {
    await Promise.all([local.saveDevice({ lastSync: { 'paisaflow-meta.json': 9 } }), local.saveDevice({ lastPull: 7 })]);
    expect(local.getDevice()).toMatchObject({ lastSync: { 'paisaflow-meta.json': 9 }, lastPull: 7 });
    local.close();
    await local.open('A');
    expect(local.getDevice()).toMatchObject({ lastSync: { 'paisaflow-meta.json': 9 }, lastPull: 7 });
  });

  it('TC-M7-010 lastSeen 1000, now 5000 → updatedAt 5000, own deviceId', async () => {
    await local.saveDevice({ lastSeen: 1000 });
    vi.setSystemTime(5000);
    const r = local.stamp({ id: 'x' });
    expect(r).toEqual({ id: 'x', updatedAt: 5000, deviceId: local.getDevice().deviceId, deleted: false });
  });

  it('TC-M7-020 insertIfAbsent empty → true; updatedAt 0 kept; entries-2026 queued; lastSeen unchanged', async () => {
    const seen = local.getDevice().lastSeen;
    const fn = vi.fn();
    local.on('change', fn);
    expect(await local.insertIfAbsent(fix('e-fix-f-1-2026-12', 0))).toBe(true);
    expect(local.getEntry('e-fix-f-1-2026-12')!.updatedAt).toBe(0);
    expect((await local.outboxFiles()).map((o) => o.file)).toEqual(['paisaflow-entries-2026.json']);
    expect(local.getDevice().lastSeen).toBe(seen);
    expect(fn).toHaveBeenCalledOnce();
  });

  it('TC-M7-021 live exists → false, unchanged, nothing queued', async () => {
    await local.insertIfAbsent(fix('e-fix-f-1-2026-12', 0));
    await local.clearOutbox('paisaflow-entries-2026.json', (await local.outboxFiles())[0].seq);
    expect(await local.insertIfAbsent({ ...fix('e-fix-f-1-2026-12', 0), amount: 999 })).toBe(false);
    expect(local.getEntry('e-fix-f-1-2026-12')!.amount).toBe(100);
    expect(await local.outboxFiles()).toEqual([]);
  });

  it('TC-M7-022 tombstone exists → false', async () => {
    await local.insertIfAbsent(fix('e-fix-f-1-2026-12', 0));
    await local.deleteEntry('e-fix-f-1-2026-12');
    expect(await local.insertIfAbsent(fix('e-fix-f-1-2026-12', 0))).toBe(false);
    expect(local.getEntry('e-fix-f-1-2026-12')!.deleted).toBe(true);
  });

  it('TC-M7-023 getEntry returns tombstone; entriesInYear(2026) excludes it', async () => {
    await local.putEntry(ent('e-1', '2026-12-01'));
    await local.putEntry(ent('e-2', '2026-12-02'));
    await local.deleteEntry('e-1');
    expect(local.getEntry('e-1')).toMatchObject({ id: 'e-1', deleted: true });
    expect(local.entriesInYear(2026).map((e) => e.id)).toEqual(['e-2']);
  });

  it('TC-M7-025 moveEntry e-5 2026-12-31 → 2027-01-02 under newRec.id; both files queued', async () => {
    await local.putEntry(ent('e-5', '2026-12-31'));
    const old = local.getEntry('e-5')!;
    await local.moveEntry(old, { ...old, id: 'e-6', date: '2027-01-02' });
    expect(local.getEntry('e-5')!.deleted).toBe(true);
    expect(local.getEntry('e-6')).toMatchObject({ date: '2027-01-02', deleted: false });
    expect(local.getEntry('e-6')!.updatedAt).toBeGreaterThan(old.updatedAt);
    expect((await local.outboxFiles()).map((o) => o.file).sort()).toEqual(['paisaflow-entries-2026.json', 'paisaflow-entries-2027.json']);
    await local.moveEntry(local.getEntry('e-6')!, { ...local.getEntry('e-6')!, date: '2028-01-01' }); // same id → new uuid
    expect(local.entriesInYear(2028)[0].id).not.toBe('e-6');
  });

  it('TC-M7-026 queue twice → one row, seq increased', async () => {
    await local.queue('paisaflow-meta.json');
    const [a] = await local.outboxFiles();
    await local.queue('paisaflow-meta.json');
    const rows = await local.outboxFiles();
    expect(rows).toHaveLength(1);
    expect(rows[0].seq).toBeGreaterThan(a.seq);
  });

  it('OP-M7-3 putProfile/putPrefs/putRecord carry deviceId and queue meta', async () => {
    await local.putProfile({ name: 'Akhil' });
    await local.putPrefs({ lang: 'ml' });
    await local.putRecord('categories', { id: 'c-x', name: 'X', typeId: 't-exp', updatedAt: 0, deviceId: '', deleted: false });
    const m = local.getMeta()!;
    const dev = local.getDevice().deviceId;
    expect([m.profile!.deviceId, m.prefs!.deviceId, m.categories[0].deviceId]).toEqual([dev, dev, dev]);
    expect(m.profile!.name).toBe('Akhil');
    expect((await local.outboxFiles()).map((o) => o.file)).toEqual(['paisaflow-meta.json']);
    local.close();
    await local.open('A');
    expect(local.getMeta()!.prefs!.lang).toBe('ml');
  });
});

describe('putMany: atomic meta + entries write (M6-LLD §5.2, §6)', () => {
  beforeEach(async () => { await local.open('A'); });
  const cat = { id: 'c-x', name: 'Gym', typeId: 't-exp', kind: 'payable', updatedAt: 0, deviceId: '', deleted: false };

  it('TC-M6-107 one transaction: stamped, both files queued, one change event', async () => {
    const fn = vi.fn();
    local.on('change', fn);
    await local.putMany({ categories: [cat] }, [ent('e-1', '2025-03-01'), ent('e-2', '2026-12-01')]);
    const dev = local.getDevice().deviceId;
    expect(local.getMeta()!.categories).toEqual([{ ...cat, updatedAt: NOW, deviceId: dev }]);
    expect(local.getEntry('e-1')).toMatchObject({ deviceId: dev });
    expect((await local.outboxFiles()).map((o) => o.file).sort()).toEqual(['paisaflow-entries-2025.json', 'paisaflow-entries-2026.json', 'paisaflow-meta.json']);
    expect(fn).toHaveBeenCalledOnce();
    local.close();
    await local.open('A');
    expect(local.getMeta()!.categories[0].id).toBe('c-x');
  });

  it('TC-M6-107 a failing record writes neither half', async () => {
    await expect(local.putMany({ categories: [cat] }, [ent('e-1', '2026-12-01'), { ...ent('e-2', '2026-12-01'), id: undefined as unknown as string }])).rejects.toBeTruthy();
    expect(local.getMeta()).toBeNull();
    expect(local.getEntry('e-1')).toBeUndefined();
    local.close();
    await local.open('A');
    expect([local.getMeta(), local.getEntry('e-1')]).toEqual([null, undefined]);
  });
});

describe('read API and sync helpers', () => {
  beforeEach(async () => { await local.open('A'); });
  const efile = (es: ReturnType<typeof ent>[]) => ({ schema: 1, year: 2026, entries: es });

  it('TC-M7-036 entriesBetween("2026-12-01","2026-12-31") → the two live Dec entries, sorted, inclusive', async () => {
    await local.putEntry(ent('e-c', '2026-12-31'));
    await local.putEntry(ent('e-a', '2026-11-30'));
    await local.putEntry(ent('e-b', '2026-12-01'));
    await local.putEntry(ent('e-d', '2026-12-15'));
    await local.deleteEntry('e-d');
    expect(local.entriesBetween('2026-12-01', '2026-12-31').map((e) => e.id)).toEqual(['e-b', 'e-c']);
  });

  it('TC-M7-037 knownYears = [2023, 2025, 2026]', async () => {
    await local.putEntry(ent('e-1', '2026-03-01'));
    await local.saveDevice({ fileIds: { 'paisaflow-entries-2023.json': 'a', 'paisaflow-entries-2025.json': 'b', 'paisaflow-meta.json': 'm' } });
    expect(local.knownYears()).toEqual([2023, 2025, 2026]);
  });

  it('TC-M7-038 dataVersion +1 put; same after false insert; +1 writing merge; same after no-op merge', async () => {
    const v = local.dataVersion();
    await local.putEntry(ent('e-1', '2026-12-01'));
    expect(local.dataVersion()).toBe(v + 1);
    await local.insertIfAbsent(ent('e-1', '2026-12-01'));
    expect(local.dataVersion()).toBe(v + 1);
    await local.applyMerged('paisaflow-entries-2026.json', efile([ent('e-2', '2026-12-02', { updatedAt: 10, deviceId: 'd-x' })]));
    expect(local.dataVersion()).toBe(v + 2);
    await local.applyMerged('paisaflow-entries-2026.json', efile([ent('e-2', '2026-12-02', { updatedAt: 10, deviceId: 'd-x' })]));
    expect(local.dataVersion()).toBe(v + 2);
  });

  it('TC-M7-011 applyMerged updatedAt 9000, stamp at 4000 → 9001', async () => {
    vi.setSystemTime(4000);
    await local.applyMerged('paisaflow-entries-2026.json', efile([ent('e-2', '2026-12-02', { updatedAt: 9000, deviceId: 'd-x' })]));
    expect(local.stamp({}).updatedAt).toBe(9001);
  });

  it('TC-M7-028 applyMerged with 7000 keeps local 8000', async () => {
    await local.saveDevice({ lastSeen: 7999 });
    vi.setSystemTime(1000);
    await local.putEntry(ent('e-1', '2026-12-01', { amount: 8 }));
    expect(local.getEntry('e-1')!.updatedAt).toBe(8000);
    await local.applyMerged('paisaflow-entries-2026.json', efile([ent('e-1', '2026-12-01', { updatedAt: 7000, deviceId: 'd-x', amount: 7 })]));
    expect(local.getEntry('e-1')).toMatchObject({ updatedAt: 8000, amount: 8 });
  });

  it('TC-M7-041 applyMerged(META_FILE) keeps 5000 / d-x; queue → outbox paisaflow-meta.json', async () => {
    const cat = { id: 'c-x', name: 'X', typeId: 't-exp', updatedAt: 5000, deviceId: 'd-x', deleted: false };
    await local.applyMerged('paisaflow-meta.json', { schema: 1, types: [], categories: [cat], fixed: [], budgets: [], prefs: { lang: 'ta', updatedAt: 3 } });
    expect(await local.outboxFiles()).toEqual([]);
    await local.queue('paisaflow-meta.json');
    expect(local.getMeta()!.categories).toEqual([cat]);
    expect(local.getMeta()!.prefs!.lang).toBe('ta');
    expect((await local.outboxFiles()).map((o) => o.file)).toEqual(['paisaflow-meta.json']);
    local.close();
    await local.open('A');
    expect(local.getMeta()!.categories).toEqual([cat]);
  });

  it('fileSnapshot: null meta → null; entries file includes tombstones of that year only', async () => {
    expect(local.fileSnapshot('paisaflow-meta.json')).toBeNull();
    await local.putEntry(ent('e-1', '2026-12-01'));
    await local.putEntry(ent('e-2', '2025-12-01'));
    await local.deleteEntry('e-1');
    const s = local.fileSnapshot('paisaflow-entries-2026.json')!;
    expect(s).toMatchObject({ schema: 1, year: 2026 });
    expect((s as { entries: { id: string; deleted: boolean }[] }).entries.map((e) => [e.id, e.deleted])).toEqual([['e-1', true]]);
  });

  it('clearOutbox keeps the row when seq moved on', async () => {
    await local.queue('paisaflow-meta.json');
    const [{ seq }] = await local.outboxFiles();
    await local.queue('paisaflow-meta.json');
    await local.clearOutbox('paisaflow-meta.json', seq);
    expect(await local.outboxFiles()).toHaveLength(1);
    await local.clearOutbox('paisaflow-meta.json', (await local.outboxFiles())[0].seq);
    expect(await local.outboxFiles()).toEqual([]);
  });
});

describe('quick meta writes (TC-M6-118)', () => {
  beforeEach(async () => { await local.open('A'); });
  const cat = { id: 'c-x', name: 'X', typeId: 't-exp', updatedAt: 0, deviceId: '', deleted: false };
  const remote = { ...cat, id: 'c-r', updatedAt: 5, deviceId: 'd-x' };
  const reopen = async () => { local.close(); await local.open('A'); };
  const check = async (assert: () => void) => { assert(); await reopen(); assert(); };

  it('TC-M6-118 writes fired before the previous commit all survive', async () => {
    await Promise.all([local.putPrefs({ theme: 'dark' }), local.putPrefs({ currency: '$' }), local.putProfile({ name: 'A' }),
      local.putRecord('categories', cat), local.putMany({ types: [{ ...cat, id: 't-x', kind: 'expense' }] }), local.putPrefs({ miniSidebar: true })]);
    await check(() => {
      const m = local.getMeta()!;
      expect(m.prefs).toMatchObject({ theme: 'dark', currency: '$', miniSidebar: true });
      expect(m.profile!.name).toBe('A');
      expect([m.categories[0].id, m.types[0].id]).toEqual(['c-x', 't-x']);
    });
  });

  it('TC-M6-118 a sync merge and a local write in flight together keep both', async () => {
    const merged = { schema: 1, types: [], categories: [remote], fixed: [], budgets: [] };
    await Promise.all([local.putPrefs({ theme: 'dark' }), local.applyMerged('paisaflow-meta.json', merged), local.putRecord('categories', cat)]);
    await check(() => {
      expect(local.getMeta()!.prefs!.theme).toBe('dark');
      expect(local.getMeta()!.categories.map((c) => c.id).sort()).toEqual(['c-r', 'c-x']);
    });
  });

  it('TC-M6-118 a write made during a merge is stamped above the merged record', async () => {
    const prefs = { theme: 'light' as const, updatedAt: NOW + 5000, deviceId: 'd-x' };
    await Promise.all([local.applyMerged('paisaflow-meta.json', { schema: 1, types: [], categories: [], fixed: [], budgets: [], prefs }),
      local.putPrefs({ theme: 'dark' })]);
    expect(local.getMeta()!.prefs!.updatedAt).toBeGreaterThan(prefs.updatedAt);
  });

  it('TC-M6-118 a failed write rejects alone and leaves no trace in the next one', async () => {
    const bad = local.putPrefs({ currency: '$', bad: () => 1 } as never);
    const good = local.putPrefs({ theme: 'dark' });
    await expect(bad).rejects.toMatchObject({ name: 'DataCloneError' });
    await good;
    await check(() => {
      expect(local.getMeta()!.prefs!.theme).toBe('dark');
      expect(local.getMeta()!.prefs).not.toHaveProperty('currency');
    });
  });

  it('TC-M6-118 writes started before close() land in their own account', async () => {
    const done = Promise.all([local.putPrefs({ theme: 'dark' }), local.putPrefs({ currency: '$' })]);
    local.close();
    await local.open('B');
    await done;
    await local.open('B');
    expect((await new Promise<unknown>((res) => {
      const r = indexedDB.open('paisaflow-B');
      r.onsuccess = () => { const g = r.result.transaction('meta').objectStore('meta').get('meta'); g.onsuccess = () => { r.result.close(); res(g.result); }; };
    }))).toBeUndefined();
    local.close();
    await local.open('A');
    expect(local.getMeta()!.prefs).toMatchObject({ theme: 'dark', currency: '$' });
  });
});
