// M7 local store tests: fake-indexeddb, Map-backed localStorage, today fixed at 2026-12-13.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type Local = typeof import('./local.ts');
let local: Local;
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
    for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); // let onblocked fire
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
