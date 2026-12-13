// M7 merge rules (pure): no IndexedDB, no network.
import { describe, it, expect } from 'vitest';
import { merge, mergeOne, purge, mergeFile, canon, SchemaError, type MetaFile, type EntriesFile } from './sync.ts';
import { TOMBSTONE_TTL_MS } from '../config.ts';

type R = { id: string; updatedAt: number; deviceId: string; deleted: boolean; amount?: number };
const r = (id: string, t: number, dev = 'd1', del = false, extra: Partial<R> = {}): R => ({ id, updatedAt: t, deviceId: dev, deleted: del, ...extra });
const T = new Date(2026, 11, 13).getTime();
const meta = (p: Partial<MetaFile> = {}): MetaFile => ({ schema: 1, types: [], categories: [], fixed: [], budgets: [], ...p });
const efile = (entries: R[]): EntriesFile => ({ schema: 1, year: 2026, entries: entries.map((e) => ({ date: '2026-12-01', amount: 1, ...e })) });

describe('merge', () => {
  it('TC-M7-001 union sorted by id', () => expect(merge([r('b', 1, 'd1')], [r('a', 1, 'd2')]).map((x) => x.id)).toEqual(['a', 'b']));
  it('TC-M7-002 larger updatedAt wins (300)', () =>
    expect(merge([r('a', 5, 'd1', false, { amount: 250 })], [r('a', 7, 'd2', false, { amount: 300 })])[0].amount).toBe(300));
  it('TC-M7-003 tie → d-bb, both orders', () => {
    expect(merge([r('a', 5, 'd-aa')], [r('a', 5, 'd-bb')])[0].deviceId).toBe('d-bb');
    expect(merge([r('a', 5, 'd-bb')], [r('a', 5, 'd-aa')])[0].deviceId).toBe('d-bb');
  });
  it('TC-M7-004 tombstone beats older live', () => expect(merge([r('a', 5)], [r('a', 9, 'd1', true)])[0].deleted).toBe(true));
  it('TC-M7-005 newer live beats tombstone', () => expect(merge([r('a', 5, 'd1', true)], [r('a', 9)])[0].deleted).toBe(false));

  it('TC-M7-006 100 random cases, all permutations equal canon', () => {
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    // (id, updatedAt, deviceId) identifies one version, as stamp() guarantees; ties differ only by deviceId
    const rec = (i: number, t: number, d: number) => r('id' + i, t, 'd' + d, (i + t + d) % 2 === 1, { amount: i * 100 + t * 10 + d });
    const list = () => Array.from({ length: rnd(6) }, () => rec(rnd(5), rnd(4), rnd(3)));
    for (let i = 0; i < 100; i++) {
      const [A, B, C] = [list(), list(), list()];
      const perms = [[A, B, C], [A, C, B], [B, A, C], [B, C, A], [C, A, B], [C, B, A]];
      const outs = perms.map(([x, y, z]) => canon(merge(merge(x, y), z)));
      expect(new Set(outs).size).toBe(1);
    }
  });

  it('TC-M7-007 prefs lang de wins (12 > 10); profile the same way', () => {
    const out = mergeFile(meta({ prefs: { lang: 'ml', updatedAt: 10 }, profile: { name: 'A', updatedAt: 3 } }),
      meta({ prefs: { lang: 'de', updatedAt: 12 }, profile: { name: 'B', updatedAt: 2 } }), T);
    expect(out.prefs!.lang).toBe('de');
    expect(out.profile!.name).toBe('A');
  });

  it('TC-M7-008 missing deviceId = "" no error', () => {
    const a: { name: string; updatedAt: number; deviceId?: string } = { name: 'A', updatedAt: 5 };
    const b: typeof a = { name: 'B', updatedAt: 5 };
    expect(mergeOne(a, b)).toBe(a);
    expect(mergeOne(b, a)).toBe(b);
    expect(mergeOne({ ...a, deviceId: 'd' }, b)!.name).toBe('A');
    expect(mergeOne(b, { ...a, deviceId: 'd' })!.name).toBe('A');
  });

  it('TC-M7-024 auto-post updatedAt 0 loses to edit 5000', () =>
    expect(merge([r('e-fix-f-1-2026-12', 0, 'd1')], [r('e-fix-f-1-2026-12', 5000, 'd2', false, { amount: 7 })])[0].amount).toBe(7));

  it('drops records without string id', () => expect(merge([], [{ amount: 1 }, null, { id: 5 }])).toEqual([]));
});

describe('purge', () => {
  it('TC-M7-012 T-90d-1ms purged', () => expect(purge([r('x', T - TOMBSTONE_TTL_MS - 1, 'd', true)], T)).toEqual([]));
  it('TC-M7-013 T-90d and T-89d kept', () =>
    expect(purge([r('x', T - TOMBSTONE_TTL_MS, 'd', true), r('y', T - 89 * 86_400_000, 'd', true)], T)).toHaveLength(2));
  it('TC-M7-014 c-food, b-2026-01, e-fix-f-1-2026-01 and old live kept', () => {
    const old = T - TOMBSTONE_TTL_MS - 1;
    const list = [r('c-food', old, 'd', true), r('b-2026-01', old, 'd', true), r('e-fix-f-1-2026-01', old, 'd', true), r('e-9', old)];
    expect(purge(list, T)).toHaveLength(4);
  });
});

describe('mergeFile and canon', () => {
  it('TC-M7-015 canon', () => expect(canon({ b: 1, a: { d: 2, c: 3 } })).toBe(canon({ a: { c: 3, d: 2 }, b: 1 })));
  it('TC-M7-016 schema 2 → SchemaError', () => expect(() => mergeFile(meta(), meta({ schema: 2 }), T)).toThrow(SchemaError));
  it('remote null → local; sync taken from remote, not merged', () => {
    const l = meta({ types: [r('t-exp', 1) as never] });
    expect(mergeFile(l, null)).toBe(l);
    expect(mergeFile(l, meta({ sync: { lastWriter: 'd-z', writtenAt: 9 } }), T).sync).toEqual({ lastWriter: 'd-z', writtenAt: 9 });
  });
  it('TC-M7-120 file restore: newer wins, nothing removed', () => {
    const local = efile([r('e-1', 10, 'd1', false, { amount: 1 }), r('e-2', 50, 'd1', false, { amount: 2 }), r('e-3', 5)]);
    const imported = efile([r('e-1', 20, 'd9', false, { amount: 11 }), r('e-2', 40, 'd9', false, { amount: 22 }), r('e-4', 1)]);
    const out = mergeFile(local, imported, T);
    expect(out.entries.map((e) => [e.id, e.amount])).toEqual([['e-1', 11], ['e-2', 2], ['e-3', 1], ['e-4', 1]]);
  });
});
