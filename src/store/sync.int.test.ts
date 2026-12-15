// @vitest-environment jsdom
// M7 sync integration: fake-indexeddb + mock Drive (drive.fake.ts) + fake auth. No real Google.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fakeDrive, makeDevice } from './drive.fake.ts';
import type { Entry } from './local.ts';

const auth = vi.hoisted(() => ({ ensureToken: vi.fn(), invalidateToken: vi.fn() }));
vi.mock('../auth/google.ts', () => auth);

const NOW = new Date(2026, 11, 13, 12, 0, 0).getTime();
const E26 = 'paisaflow-entries-2026.json', META = 'paisaflow-meta.json';
const ent = (id: string, date = '2026-12-05', extra: Partial<Entry> = {}): Entry =>
  ({ id, date, amount: 100, typeId: 't-exp', kind: 'expense', catId: 'c-food', updatedAt: 0, deviceId: '', deleted: false, ...extra });
const onboarded = { name: 'A', job: 'Salaried employee', phone: '9876543210', monthlyIncome: 50000, onboardedAt: '2026-12-13T10:00:00Z' };

let drive: ReturnType<typeof fakeDrive>;
let devices: Awaited<ReturnType<typeof makeDevice>>[] = [];
async function device(sub = '1') { const d = await makeDevice(sub); devices.push(d); return d; }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(NOW);
  drive = fakeDrive();
  vi.stubGlobal('fetch', drive.fetch);
  auth.ensureToken.mockReset().mockResolvedValue('tok');
  auth.invalidateToken.mockReset();
});
afterEach(() => {
  for (const d of devices) { d.sync.stop(); d.local.close(); }
  devices = [];
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('chipText', () => {
  it('TC-M7-017 chipText exact', async () => {
    const { sync } = await device();
    const s = (state: import('./sync.ts').SyncState, lastOk: number | null = null) => sync.chipText({ state, lastOk, pending: 0, attempt: 0 });
    expect(s('saved', NOW - 120_000)).toBe('Saved to Google Drive · 2 min ago');
    expect(s('saved')).toBe('Saved to Google Drive');
    expect(s('saving')).toBe('Saving…');
    expect(s('offline')).toBe('Offline: changes saved on this phone');
    expect(s('token')).toBe('Tap to back up to Google Drive');
    expect(s('failed')).toBe('Backup failed, retrying');
    expect(s('quota')).toBe('Your Google Drive is full; backup paused');
  });
});

describe('syncFile', () => {
  it('TC-M7-103 merged = remote → GET only', async () => {
    drive.put(E26, { schema: 1, year: 2026, entries: [ent('e-1', '2026-12-05', { updatedAt: 5, deviceId: 'd-x' })] });
    const { local, sync } = await device();
    await sync.syncFile(E26, { interactive: false });
    expect(local.getEntry('e-1')!.updatedAt).toBe(5);
    expect(drive.calls.map((c) => c.method)).toEqual(['GET', 'GET', 'GET']); // folder lookup, file list, download
    expect(sync.status().state).toBe('saved');
  });

  it('TC-M7-104 missing → POST, id in device.fileIds', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    await sync.syncFile(E26, { interactive: false });
    expect(drive.count('POST', /upload/)).toBe(1);
    expect(drive.folders.size).toBe(1); // created just before the first upload
    const id = local.getDevice().fileIds[E26];
    expect(drive.files.get(id)!.name).toBe(E26);
    expect(drive.content(E26)[0].entries.map((e: Entry) => e.id)).toEqual(['e-1']);
    expect(await local.outboxFiles()).toEqual([]);
    expect(local.getDevice().lastSync[E26]).toBe(NOW);
  });

  it('TC-M7-105 / TC-M7-N05 cached id 404 → list(), created from local copy', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    await local.saveDevice({ fileIds: { [E26]: 'gone' } });
    await sync.syncFile(E26, { interactive: false });
    expect(drive.count('GET', /orderBy/)).toBe(2); // re-list, then the lookup before the first upload
    expect(drive.count('POST', /upload/)).toBe(1);
    expect(local.getDevice().fileIds[E26]).not.toBe('gone');
    expect(drive.content(E26)[0].entries).toHaveLength(1);
    expect(sync.status().state).toBe('saved');
  });

  it('TC-M7-106 two entries-2027 → merged, PATCH smaller id, DELETE other', async () => {
    const E27 = 'paisaflow-entries-2027.json';
    const a = drive.put(E27, { schema: 1, year: 2027, entries: [ent('e-a', '2027-01-02', { updatedAt: 1, deviceId: 'd-1' })] });
    const b = drive.put(E27, { schema: 1, year: 2027, entries: [ent('e-b', '2027-01-03', { updatedAt: 1, deviceId: 'd-2' })] });
    const { local, sync } = await device();
    await sync.syncFile(E27, { interactive: false });
    expect(drive.calls.filter((c) => c.method === 'PATCH').map((c) => c.url)).toEqual([expect.stringContaining(`/files/${a}?`)]);
    expect(drive.calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([expect.stringContaining(`/files/${b}`)]);
    expect([...drive.files.keys()]).toEqual([a]);
    expect(drive.content(E27)[0].entries.map((e: Entry) => e.id)).toEqual(['e-a', 'e-b']);
    expect(local.entriesInYear(2027)).toHaveLength(2);
  });

  it('TC-M7-107 / TC-M7-N03 token null → no Drive call, token, outbox kept; interactive → saved', async () => {
    const { local, sync } = await device();
    auth.ensureToken.mockImplementation(async (o?: { interactive?: boolean }) => (o?.interactive ? 'tok' : null));
    await local.putEntry(ent('e-1'));
    await sync.syncFile(E26, { interactive: false });
    expect(drive.calls).toEqual([]);
    expect(sync.status().state).toBe('token');
    expect(sync.chipText(sync.status())).toBe('Tap to back up to Google Drive');
    expect(await local.outboxFiles()).toHaveLength(1);
    await sync.syncFile(E26, { interactive: true });
    expect(auth.ensureToken).toHaveBeenLastCalledWith({ interactive: true });
    expect(sync.status().state).toBe('saved');
    expect(await local.outboxFiles()).toEqual([]);
  });

  it('TC-M7-108 401 once → invalidateToken, silent retry ok', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    drive.fail(/GET .*files\?q=/, 401, 'authError', 1);
    await sync.syncFile(E26, { interactive: false });
    expect(auth.invalidateToken).toHaveBeenCalledOnce();
    expect(auth.ensureToken).toHaveBeenCalledTimes(2);
    expect(auth.ensureToken).toHaveBeenLastCalledWith({ interactive: false });
    expect(sync.status().state).toBe('saved');
  });

  it('TC-M7-109 / TC-M7-N04 403 insufficientPermissions → token, no retry', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    drive.fail(/GET/, 403, 'insufficientPermissions');
    await sync.syncFile(E26, { interactive: false });
    expect(sync.status().state).toBe('token');
    expect(drive.calls).toHaveLength(1);
    expect(local.getEntry('e-1')).toBeDefined();
    expect(await local.outboxFiles()).toHaveLength(1);
  });

  it('TC-M7-110 / TC-M7-N02 403 storageQuotaExceeded → quota; putEntry still saved + queued', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    drive.fail(/POST/, 403, 'storageQuotaExceeded');
    await sync.syncFile(E26, { interactive: false });
    expect(sync.status().state).toBe('quota');
    expect(sync.chipText(sync.status())).toBe('Your Google Drive is full; backup paused');
    await local.putEntry(ent('e-2'));
    expect(local.getEntry('e-2')).toBeDefined();
    expect((await local.outboxFiles()).map((o) => o.file)).toEqual([E26]);
  });

  it('failed run notifies listeners with the pending count', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    drive.fail(/POST/, 500);
    const seen: number[] = [];
    sync.on('status', (s) => seen.push(s.pending));
    await sync.syncFile(E26, { interactive: false });
    expect(seen.at(-1)).toBe(1);
  });

  it('TC-M7-027 edit during sync (seq 3→4) keeps outbox row, file synced again in the same run', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    const impl = drive.fetch.getMockImplementation()!;
    drive.fetch.mockImplementationOnce(async (u, i) => { await local.putEntry(ent('e-2')); return impl(u, i); });
    await sync.syncFile(E26, { interactive: false });
    expect(await local.outboxFiles()).toEqual([]);
    expect(drive.content(E26)[0].entries.map((e: Entry) => e.id)).toEqual(['e-1', 'e-2']);
  });

  it('TC-M7-101 / TC-M7-P03 two devices: e-1 deleted, e-2 present everywhere', async () => {
    const A = await device('1');
    await A.local.putEntry(ent('e-1', '2026-12-05', { amount: 200 }));
    await A.sync.syncFile(E26, { interactive: false });
    const B = await device('1');
    await B.sync.syncFile(E26, { interactive: false });
    expect(B.local.getEntry('e-1')!.amount).toBe(200);
    // both offline: A edits e-1 and adds e-2 at 10:00; B deletes e-1 at 10:05
    vi.setSystemTime(NOW + 60_000);
    await A.local.putEntry({ ...A.local.getEntry('e-1')!, amount: 250 });
    await A.local.putEntry(ent('e-2'));
    vi.setSystemTime(NOW + 5 * 60_000);
    await B.local.deleteEntry('e-1');
    vi.setSystemTime(NOW + 30 * 60_000);
    await A.sync.syncFile(E26, { interactive: false });
    await B.sync.syncFile(E26, { interactive: false });
    await A.sync.syncFile(E26, { interactive: false });
    const remote = drive.content(E26)[0].entries as Entry[];
    expect(remote.map((e) => [e.id, e.deleted])).toEqual([['e-1', true], ['e-2', false]]);
    for (const d of [A, B]) {
      expect(d.local.getEntry('e-1')!.deleted).toBe(true);
      expect(d.local.entriesInYear(2026).map((e) => e.id)).toEqual(['e-2']);
    }
  });
});

describe('Paisa Route folder', () => {
  it('restore on an empty Drive creates no folder', async () => {
    const { sync } = await device();
    expect(await sync.restore()).toEqual({ found: false });
    expect(drive.folders.size).toBe(0);
    expect(drive.count('POST')).toBe(0);
  });

  it('returning user with local data and an empty Drive uploads meta and every year', async () => {
    const { local, sync } = await device();
    await local.applyMerged(META, metaFile() as never);
    await local.putEntry(ent('e-25', '2025-03-01'));
    await local.putEntry(ent('e-26', '2026-03-01'));
    await sync.syncFile(META, { interactive: false });
    expect(drive.folders.size).toBe(1);
    expect([...drive.files.values()].map((f) => f.name).sort()).toEqual(['paisaflow-entries-2025.json', E26, META].sort());
  });

  it('two racing folders: files of both are merged, nothing lost', async () => {
    const f1 = drive.folder(), f2 = drive.folder();
    drive.put(E26, efile(2026, [ent('e-a', '2026-12-01', { updatedAt: 1, deviceId: 'd-1' })]), undefined, f1);
    drive.put(E26, efile(2026, [ent('e-b', '2026-12-02', { updatedAt: 1, deviceId: 'd-2' })]), undefined, f2);
    const { local, sync } = await device();
    await sync.syncFile(E26, { interactive: false });
    expect(local.entriesInYear(2026).map((e) => e.id).sort()).toEqual(['e-a', 'e-b']);
    expect(drive.content(E26)).toHaveLength(1);
    expect(drive.content(E26)[0].entries).toHaveLength(2);
  });
});

describe('Review Focus', () => {
  it('Review Focus 1: corrupt download (invalid JSON) → failed, no POST/PATCH, outbox kept', async () => {
    drive.put(E26, '{"sch');
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    await sync.syncFile(E26, { interactive: false });
    expect(sync.status().state).toBe('failed');
    expect(drive.count('POST') + drive.count('PATCH')).toBe(0);
    expect(await local.outboxFiles()).toHaveLength(1);
  });

  it('Review Focus 2: null meta → no upload of paisaflow-meta.json (ADR-008)', async () => {
    const { local, sync } = await device();
    await sync.syncFile(META, { interactive: false });
    expect(drive.count('POST') + drive.count('PATCH')).toBe(0);
    expect(local.getMeta()).toBeNull();
    drive.put(META, { schema: 1, profile: { ...onboarded, updatedAt: 5, deviceId: 'd-x' }, types: [], categories: [], fixed: [], budgets: [] });
    await sync.syncFile(META, { interactive: false });
    expect(local.getMeta()!.profile!.job).toBe('Salaried employee');
    expect(drive.count('POST') + drive.count('PATCH')).toBe(0);
  });

  it('Review Focus 3 / TC-M7-016: remote schema 2 → no PATCH, failed', async () => {
    drive.put(E26, { schema: 2, year: 2026, entries: [] });
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    await sync.syncFile(E26, { interactive: false });
    expect(sync.status().state).toBe('failed');
    expect(drive.count('PATCH') + drive.count('POST')).toBe(0);
    expect(await local.outboxFiles()).toHaveLength(1);
  });

  it('Review Focus 4: applyMerged rejects → no PATCH, outbox kept', async () => {
    drive.put(E26, { schema: 1, year: 2026, entries: [ent('e-9', '2026-12-01', { updatedAt: 5, deviceId: 'd-x' })] });
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    const orig = IDBDatabase.prototype.transaction;
    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, stores, mode) {
      if (Array.isArray(stores) && stores.join() === 'meta,entries,device') throw new DOMException('full', 'QuotaExceededError');
      return orig.call(this, stores, mode);
    });
    await sync.syncFile(E26, { interactive: false });
    expect(sync.status().state).toBe('failed');
    expect(drive.count('PATCH') + drive.count('POST')).toBe(0);
    expect(await local.outboxFiles()).toHaveLength(1);
  });
});

// fake-indexeddb runs on real setImmediate: let a whole sync run finish without moving the fake clock
const flush = async () => { for (let i = 0; i < 300; i++) await new Promise<void>((r) => (globalThis as unknown as { setImmediate: (f: () => void) => void }).setImmediate(r)); };
const advance = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await flush(); };
const setVisibility = (v: 'visible' | 'hidden') => Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
const metaFile = (extra: object = {}) =>
  ({ schema: 1, profile: { ...onboarded, updatedAt: 5, deviceId: 'd-x' }, types: [], categories: [], fixed: [], budgets: [], ...extra });
const efile = (year: number, entries: Entry[] = []) => ({ schema: 1, year, entries });
const uploads = () => drive.count('POST') + drive.count('PATCH');
const net = () => navigator as unknown as { onLine: boolean };

describe('scheduling and back-off', () => {
  beforeEach(() => setVisibility('visible'));

  it('TC-M7-019 delays 5 s, 30 s, 2 min, 10 min, 10 min; success resets', async () => {
    setVisibility('hidden'); // no 5-minute pulls in between
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    drive.fail(/POST/, 500);
    sync.start();
    await flush();
    expect(drive.count('POST')).toBe(1);
    for (const [i, d] of [5_000, 30_000, 120_000, 600_000, 600_000].entries()) {
      await advance(d - 1);
      expect(drive.count('POST')).toBe(i + 1);
      await advance(1);
      expect(drive.count('POST')).toBe(i + 2);
    }
    expect(sync.status()).toMatchObject({ state: 'failed', attempt: 6 });
    drive.clearFails();
    await advance(600_000);
    expect(sync.status()).toMatchObject({ state: 'saved', attempt: 0 });
    drive.fail(/PATCH/, 500);
    await local.putEntry(ent('e-2'));
    await advance(3000);
    const n = drive.count('PATCH');
    await advance(5000);
    expect(drive.count('PATCH')).toBe(n + 1); // back to 5 s
  });

  it('TC-M7-102 / TC-M7-P01 change → after 3000 ms one GET + one PATCH entries-2026; "Saved to Google Drive · just now"', async () => {
    drive.put(META, metaFile());
    drive.put(E26, efile(2026));
    const { local, sync } = await device();
    sync.start();
    await flush();
    expect(uploads()).toBe(0);
    drive.calls.length = 0;
    await local.putEntry(ent('e-1'));
    await advance(2999);
    expect(drive.calls).toEqual([]);
    await advance(1);
    expect(drive.calls.map((c) => c.method)).toEqual(['GET', 'PATCH']);
    expect(drive.calls.every((c) => c.url.includes(local.getDevice().fileIds[E26]))).toBe(true);
    expect(await local.outboxFiles()).toEqual([]);
    expect(sync.chipText(sync.status())).toBe('Saved to Google Drive · just now');
  });

  it('TC-M7-111 / TC-M7-N01 PATCH 500×3 then 200 → retries at 5 s, 30 s, 2 min, saved', async () => {
    drive.put(E26, efile(2026));
    const { local, sync } = await device();
    sync.start();
    await flush();
    drive.fail(/PATCH/, 500, 'backendError', 3);
    await local.putEntry(ent('e-1'));
    await advance(3000);
    expect(sync.chipText(sync.status())).toBe('Backup failed, retrying');
    await advance(5000);
    await advance(30_000);
    expect(drive.count('PATCH')).toBe(3);
    expect(sync.status().state).toBe('failed');
    await advance(120_000);
    expect(drive.count('PATCH')).toBe(4);
    expect(sync.status()).toMatchObject({ state: 'saved', attempt: 0 });
  });

  it('TC-M7-112 hidden → push without debounce', async () => {
    drive.put(E26, efile(2026));
    const { local, sync } = await device();
    sync.start();
    await flush();
    await local.putEntry(ent('e-1'));
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(drive.count('PATCH')).toBe(1);
  });

  it('TC-M7-113 / TC-M7-P02 offline 3 entries → online → saved', async () => {
    const { local, sync } = await device();
    sync.start();
    await flush();
    net().onLine = false;
    window.dispatchEvent(new Event('offline'));
    for (const id of ['e-1', 'e-2', 'e-3']) await local.putEntry(ent(id));
    await advance(3000);
    expect(sync.chipText(sync.status())).toBe('Offline: changes saved on this phone');
    expect(uploads()).toBe(0);
    net().onLine = true;
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(sync.status().state).toBe('saved');
    expect(await local.outboxFiles()).toEqual([]);
    expect(drive.content(E26)[0].entries).toHaveLength(3);
  });

  it('TC-M7-114 start() on 2027-01-10 pulls meta, entries-2027, entries-2026', async () => {
    vi.setSystemTime(new Date(2027, 0, 10, 9));
    const ids = [drive.put(META, metaFile()), drive.put('paisaflow-entries-2027.json', efile(2027)), drive.put(E26, efile(2026)),
      drive.put('paisaflow-entries-2025.json', efile(2025))];
    const { sync } = await device();
    sync.start();
    await flush();
    const got = drive.calls.filter((c) => c.url.includes('alt=media')).map((c) => /files\/(\w+)/.exec(c.url)![1]);
    expect(got).toEqual(ids.slice(0, 3));
  });

  it('TC-M7-115 / TC-M7-P04 5-min pull brings other device entry, change emitted', async () => {
    const id = drive.put(E26, efile(2026));
    const { local, sync } = await device();
    sync.start();
    await flush();
    const changed = vi.fn();
    local.on('change', changed);
    drive.files.get(id)!.body = JSON.stringify(efile(2026, [ent('e-9', '2026-12-10', { updatedAt: NOW, deviceId: 'd-other' })]));
    await advance(300_000);
    expect(local.getEntry('e-9')).toBeDefined();
    expect(changed).toHaveBeenCalledWith('sync');
  });

  it('TC-M7-039 versionchange → stop(), vi.getTimerCount() 0', async () => {
    const { local, sync } = await device();
    sync.start();
    await local.putEntry(ent('e-1')); // debounce timer pending
    await flush();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await new Promise<void>((res) => { const r = indexedDB.deleteDatabase('paisaflow-1'); r.onsuccess = () => res(); });
    expect(vi.getTimerCount()).toBe(0);
    expect(local.getMeta()).toBeNull();
  });
});

describe('restore, ensureYears, removeAll', () => {
  it('TC-M6-019 stop resolves only after the current run settles, then nothing more is sent', async () => {
    drive.put(E26, efile(2026));
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    let release!: () => void;
    auth.ensureToken.mockImplementationOnce(() => new Promise((r) => { release = () => r('tok'); }));
    sync.start();
    await flush();
    let stopped = false;
    const p = sync.stop().then(() => { stopped = true; });
    await flush();
    expect(stopped).toBe(false);
    await local.putEntry(ent('e-2')); // queued during the run: must not be sent after stop
    release();
    await p;
    expect(stopped).toBe(true);
    const n = drive.calls.length;
    await advance(600_000);
    expect(drive.calls.length).toBe(n);
    await expect(sync.stop()).resolves.toBeUndefined(); // nothing in flight
  });

  it('TC-M7-116 / TC-M7-P05 restore downloads 2024–2026, 2024 loan present; ensureYears([2024]) no request', async () => {
    drive.put(META, metaFile());
    drive.put('paisaflow-entries-2024.json', efile(2024, [ent('loan-1', '2024-03-01', { kind: 'receivable', person: 'Ravi', status: 'open', updatedAt: 9, deviceId: 'd-x' })]));
    drive.put('paisaflow-entries-2025.json', efile(2025));
    drive.put(E26, efile(2026));
    const { local, sync } = await device();
    expect(await sync.restore()).toEqual({ found: true });
    expect(drive.count('GET', /alt=media/)).toBe(4);
    expect(local.getEntry('loan-1')).toMatchObject({ status: 'open', person: 'Ravi' });
    expect(local.getMeta()!.profile!.job).toBe('Salaried employee');
    expect(uploads()).toBe(0);
    const n = drive.calls.length;
    expect(await sync.ensureYears([2024])).toEqual({ ok: true, missing: [], reason: null });
    expect(drive.calls.length).toBe(n);
  });

  it('TC-M7-117 no meta → {found:false}, nothing uploaded', async () => {
    drive.put(E26, efile(2026));
    const { sync } = await device();
    expect(await sync.restore()).toEqual({ found: false });
    expect(uploads()).toBe(0);
  });

  it('TC-M7-123 / TC-M7-N06 list network/500/no token → rejects DriveError, nothing written', async () => {
    drive.put(META, metaFile());
    const { local, sync } = await device();
    const { DriveError } = await import('./drive.ts');
    drive.fail(/GET .*files\?q=/, 0, 'network', 1);
    await expect(sync.restore()).rejects.toBeInstanceOf(DriveError);
    drive.fail(/GET .*files\?q=/, 500, 'backendError', 1);
    await expect(sync.restore()).rejects.toMatchObject({ status: 500 });
    auth.ensureToken.mockResolvedValue(null);
    await expect(sync.restore()).rejects.toBeInstanceOf(DriveError);
    expect(local.getMeta()).toBeNull();
  });

  it('TC-M7-118 ensureYears([2023,2022]) one GET, 2022 skipped, dataVersion up; repeat no request', async () => {
    const id = drive.put('paisaflow-entries-2023.json', efile(2023, [ent('e-23', '2023-05-01', { updatedAt: 3, deviceId: 'd-x' })]));
    const { local, sync } = await device();
    await local.saveDevice({ fileIds: { 'paisaflow-entries-2023.json': id } });
    const v = local.dataVersion();
    expect(await sync.ensureYears([2023, 2022])).toEqual({ ok: true, missing: [], reason: null });
    expect(drive.calls.map((c) => c.method)).toEqual(['GET']);
    expect(local.dataVersion()).toBe(v + 1);
    expect(local.entriesBetween('2023-01-01', '2023-12-31').map((e) => e.id)).toEqual(['e-23']);
    await sync.ensureYears([2023, 2022]);
    expect(drive.calls).toHaveLength(1);
  });

  it('TC-M7-121 offline → {ok:false, missing:[2023], reason:"offline"}', async () => {
    const { local, sync } = await device();
    await local.saveDevice({ fileIds: { 'paisaflow-entries-2023.json': 'x' } });
    net().onLine = false;
    expect(await sync.ensureYears([2023])).toEqual({ ok: false, missing: [2023], reason: 'offline' });
    expect(drive.calls).toEqual([]);
  });

  it('TC-M7-119 A setLang("ta") → B prefs.lang "ta" after pull; toast only on A', async () => {
    drive.put(META, metaFile({ prefs: { lang: 'en', updatedAt: 5, deviceId: 'd-x' } }));
    const A = await device('1');
    const trA = await import('../i18n/translate.ts');
    await A.sync.restore();
    const toastA = vi.fn();
    trA.langHooks.toast = toastA;
    const B = await device('1');
    const trB = await import('../i18n/translate.ts');
    const toastB = vi.fn();
    trB.langHooks.toast = toastB;
    await B.sync.restore();
    trA.setLang('ta');
    await flush();
    await A.sync.now();
    await B.sync.now();
    expect(B.local.getMeta()!.prefs!.lang).toBe('ta');
    expect(toastA).toHaveBeenCalledWith('Language changed');
    expect(toastB).not.toHaveBeenCalled();
  });

  it('TC-M7-043 / TC-M7-122 removeAll deletes 4 incl. uncached, 404 ok, fileIds empty; 500 → rejects', async () => {
    const ids = [drive.put(META, metaFile()), drive.put('paisaflow-entries-2025.json', efile(2025)), drive.put(E26, efile(2026)),
      drive.put('paisaflow-entries-2024.json', efile(2024))];
    const { local, sync } = await device();
    await local.saveDevice({ fileIds: { [META]: ids[0], 'paisaflow-entries-2025.json': ids[1], [E26]: ids[2] } });
    drive.fail(new RegExp(`DELETE .*${ids[1]}`), 404, 'notFound', 1);
    await sync.removeAll();
    expect(drive.calls.filter((c) => c.method === 'DELETE')).toHaveLength(5); // 4 files + the folder
    expect(drive.folders.size).toBe(0);
    expect(drive.files.size).toBe(0);
    expect(local.getDevice().fileIds).toEqual({});
    drive.put(META, metaFile());
    drive.fail(/DELETE/, 500, 'backendError', 1);
    await expect(sync.removeAll()).rejects.toMatchObject({ status: 500 });
  });
});

// M1 D12: the 3 s sign-out cap lets a run outlive its account.
describe('a run of the previous account', () => {
  // One fake Drive per account, picked by the bearer token; account 1's first request is held.
  async function switchSetup(answer: 'data' | 401) {
    const a = fakeDrive(), b = fakeDrive();
    a.put(META, { schema: 1, types: [], categories: [], fixed: [], budgets: [], profile: { ...onboarded, updatedAt: 5, deviceId: 'd-a' } }, 'a-meta');
    a.put(E26, { schema: 1, year: 2026, entries: [ent('e-a', '2026-12-05', { updatedAt: 5, deviceId: 'd-a' })] }, 'a-e26');
    b.put(E26, { schema: 1, year: 2026, entries: [ent('e-b', '2026-12-06', { updatedAt: 5, deviceId: 'd-b' })] }, 'b-e26');
    const sent: { token: string; url: string }[] = [];
    let release = () => {};
    let hold = true;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const tok = new Headers(init.headers).get('Authorization')!.slice(7);
      sent.push({ token: tok, url: String(url) });
      if (hold && String(url).includes('a-meta')) {
        hold = false;
        await new Promise<void>((r) => { release = r; });
        if (answer === 401) return new Response('{}', { status: 401 });
      }
      return (tok === 'tok' ? a : b).fetch(url, init);
    }));
    const { local, sync } = await device('1');
    const first = sync.now();
    await vi.waitFor(() => expect(hold).toBe(false));
    void sync.stop();
    local.close();
    await local.open('2');
    auth.ensureToken.mockResolvedValue('tok2');
    await sync.now(); // does not wait for account 1's held request
    expect(local.getEntry('e-b')).toBeDefined();
    expect(sync.status().state).toBe('saved');
    const before = sent.length;
    release();
    await first;
    return { a, b, local, sync, sent, before };
  }

  it('TC-M1-112 syncs no further file, starts no run and writes nothing into the next account', async () => {
    const { b, local, sync, sent, before } = await switchSetup('data');
    expect(sent.length).toBe(before);
    expect(local.getEntry('e-a')).toBeUndefined();
    expect(local.getMeta()?.profile).toBeUndefined();
    expect(JSON.stringify([...b.files.values()])).not.toContain('e-a');
    expect(sync.status().state).toBe('saved');
  });

  it('TC-M1-112 a late 401 never sends an old request with the new account\'s token', async () => {
    const { sent, before, sync } = await switchSetup(401);
    expect(sent.length).toBe(before);
    expect(sent.filter((c) => c.token === 'tok2' && c.url.includes('a-'))).toEqual([]);
    expect(auth.invalidateToken).not.toHaveBeenCalled();
    expect(sync.status().state).toBe('saved');
  });

  it('TC-M1-112 a restore that outlives sign-out does not set the chip to Saved', async () => {
    drive.put(META, metaFile());
    const year = drive.put(E26, efile(2026));
    let release: (() => void) | undefined;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes(`${year}?alt=media`)) await new Promise<void>((r) => { release = r; });
      return drive.fetch(url, init);
    }));
    const { local, sync } = await device('1');
    const restoring = sync.restore();
    await vi.waitFor(() => expect(release).toBeDefined());
    local.close();
    await local.open('2');
    const seen = vi.fn();
    sync.on('status', seen);
    release!();
    await restoring;
    expect(seen).not.toHaveBeenCalled();
  });
});
