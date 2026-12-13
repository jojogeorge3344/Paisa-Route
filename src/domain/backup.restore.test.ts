// M6 restore by merge (M6-LLD §4.4, ADR-016): real store/local.ts on fake-indexeddb and real sync merge.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Entry } from '../store/local.ts';
import type { BackupData } from './backup.ts';

type Local = typeof import('../store/local.ts');
let local: Local, sync: typeof import('../store/sync.ts'), restoreBackup: typeof import('./backup.ts').restoreBackup;

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
  local = await import('../store/local.ts');
  sync = await import('../store/sync.ts');
  ({ restoreBackup } = await import('./backup.ts'));
  await local.open('1');
});
afterEach(() => { local.close(); vi.unstubAllGlobals(); });

const e = (p: Partial<Entry>): Entry => ({ id: 'X', date: '2026-12-10', typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 500,
  updatedAt: 1, deviceId: 'd-b', deleted: false, ...p });
const meta = { types: [], categories: [], fixed: [], budgets: [] };

describe('restoreBackup', () => {
  it('TC-M6-112 TC-M6-P10 newer local kept, missing added, not restamped, idempotent', async () => {
    await local.putEntry(e({ amount: 700 })); // stamped now: newer than the backup copy
    await local.clearOutbox('paisaflow-entries-2026.json', (await local.outboxFiles())[0].seq);
    const data: BackupData = { meta, exportedAt: '', entries: [e({ updatedAt: 1 }), e({ id: 'Y', date: '2025-03-01', updatedAt: 111, deviceId: 'd-old' })] };
    const r = await restoreBackup(data, local, sync);
    expect(r).toEqual({ entries: 1, files: ['paisaflow-meta.json', 'paisaflow-entries-2025.json'] });
    expect(local.getEntry('X')!.amount).toBe(700);
    expect(local.getEntry('Y')).toMatchObject({ updatedAt: 111, deviceId: 'd-old' });
    expect((await local.outboxFiles()).map((o) => o.file)).toEqual(['paisaflow-meta.json', 'paisaflow-entries-2025.json']);
    expect((await restoreBackup(data, local, sync)).entries).toBe(0);
  });

  it('TC-M6-112 meta records keep their own stamp', async () => {
    const cat = { id: 'c-x', name: 'Groceries', typeId: 't-exp', kind: 'expense', updatedAt: 7, deviceId: 'd-a', deleted: false };
    await restoreBackup({ meta: { ...meta, categories: [cat] }, exportedAt: '', entries: [] }, local, sync);
    expect(local.getMeta()!.categories).toEqual([cat]);
  });

  it('RF5 never queues a non-year file', async () => {
    const data = { meta, exportedAt: '', entries: [{ id: 'Z', updatedAt: 9, deleted: true } as unknown as Entry, e({ id: 'W', date: '2026-02-30' })] };
    const r = await restoreBackup(data, local, sync);
    expect(r.files).toEqual(['paisaflow-meta.json']);
    expect((await local.outboxFiles()).map((o) => o.file).filter((f) => /undefined|NaN/.test(f))).toEqual([]);
  });
});
