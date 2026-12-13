// M6 backup file rules (M6-LLD §4, ADR-016). Pure: no DOM, no IndexedDB, no network.
import { describe, it, expect } from 'vitest';
import type { Entry, Meta } from '../store/local.ts';
import { seedMeta } from './settings.ts';
import { buildBackup, backupFileName, parseBackup } from './backup.ts';

const rec = { updatedAt: 5, deviceId: 'd-a', deleted: false };
const live: Entry = { id: 'e1', date: '2026-12-10', typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 450, note: 'Dinner', ...rec };
const tomb: Entry = { ...live, id: 'e2', deleted: true, updatedAt: 6 };
const meta: Meta = { ...seedMeta(), fixed: [], budgets: [], profile: { name: 'A', updatedAt: 1 }, prefs: { lang: 'en', updatedAt: 1 } };
const file = (p: object = {}, entries: unknown[] = [live]) =>
  JSON.stringify({ app: 'PaisaFlow', kind: 'backup', schema: 1, exportedAt: 'x', sub: '1', email: 'a@b.c', meta, entries, ...p });

describe('buildBackup / backupFileName / parseBackup', () => {
  it('TC-M6-015 round trip', () => {
    const text = buildBackup({ ...meta, sync: { lastWriter: 'd', writtenAt: 1 } }, [live, tomb], { sub: '1', email: 'a@b.c' }, new Date('2026-12-13T10:20:00Z'));
    expect(JSON.parse(text)).toMatchObject({ app: 'PaisaFlow', kind: 'backup', schema: 1, exportedAt: '2026-12-13T10:20:00.000Z', sub: '1', email: 'a@b.c' });
    expect(JSON.parse(text).meta).not.toHaveProperty('sync');
    const r = parseBackup(text, '1');
    expect(r.ok && r.data.entries).toEqual([live, tomb]);
    expect(r.ok && r.counts).toEqual({ entries: 1, fixed: 0, categories: 16, types: 5, budgets: 0 });
    expect(r.ok && r.skipped).toBe(0);
    expect(r.ok && r.data.meta.profile).toEqual(meta.profile);
    expect(backupFileName(new Date(2026, 11, 13))).toBe('PaisaFlow backup 2026-12-13.json');
  });

  it('TC-M6-016 TC-M6-N09 not a backup', () => {
    const bad = { ok: false, msg: 'This file is not a PaisaFlow backup' };
    expect(parseBackup('not json', '1')).toEqual(bad);
    expect(parseBackup('null', '1')).toEqual(bad);
    expect(parseBackup(file({ app: 'Other' }), '1')).toEqual(bad);
    expect(parseBackup(file({ schema: 2 }), '1')).toEqual(bad);
    expect(parseBackup(file({ meta: [] }), '1')).toEqual(bad);
    expect(parseBackup(file({ entries: {} }), '1')).toEqual(bad);
  });

  it('TC-M6-017 TC-M6-N10 other account', () =>
    expect(parseBackup(file({ sub: '2' }), '1')).toEqual({ ok: false, msg: 'This backup belongs to a different Google account' }));

  it('TC-M6-018 damaged entries skipped', () => {
    const r = parseBackup(file({}, [live, { ...live, id: 'e3', amount: -5 }, { ...live, id: undefined }]), '1');
    expect(r.ok && r.data.entries).toEqual([live]);
    expect(r.ok && r.skipped).toBe(2);
  });

  it('TC-M6-018 RF3 malformed fields and D-29 dateless tombstone', () => {
    const evil = { ...meta.categories[0], id: 'c-x', name: '<img src=x onerror=alert(1)>' };
    const r = parseBackup(file({ meta: { ...meta, categories: [evil], types: 'x', profile: 'x' } }, [
      { ...live, id: 'a', amount: '500' }, { ...live, id: 'b', updatedAt: '5' }, { ...live, id: 'c', date: '2026-13-45' },
      { ...live, id: 'd', catId: 5 }, { id: 'e', updatedAt: 9, deleted: true }, null, 'x', tomb]), '1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.meta.types).toEqual([]);
    expect(r.data.meta.categories).toEqual([evil]); // kept as the same string; escaped on render
    expect(r.data.meta.profile).toBeUndefined();
    expect(r.data.entries).toEqual([tomb]);
    expect(r.skipped).toBe(7);
    expect(r.counts.entries).toBe(0);
  });
});
