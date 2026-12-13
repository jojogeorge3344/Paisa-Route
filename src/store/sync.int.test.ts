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
    expect(drive.calls.map((c) => c.method)).toEqual(['GET', 'GET']);
    expect(sync.status().state).toBe('saved');
  });

  it('TC-M7-104 missing → POST, id in device.fileIds', async () => {
    const { local, sync } = await device();
    await local.putEntry(ent('e-1'));
    await sync.syncFile(E26, { interactive: false });
    expect(drive.count('POST')).toBe(1);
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
    expect(drive.count('GET', /files\?spaces/)).toBe(1);
    expect(drive.count('POST')).toBe(1);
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
    drive.fail(/GET .*spaces=appDataFolder/, 401, 'authError', 1);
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
