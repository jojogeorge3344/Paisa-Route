// @ts-expect-error -- no @types/node here (ADR-024: no new dependency); Vitest runs in Node
process.env.TZ = 'Asia/Kolkata'; // Review Focus 1: local date, never UTC
// M4 fixed-cost auto-post (M4-LLD §4, ADR-012). Today is passed in.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { deleteEntry, destroy, entriesBetween, getEntry, open, outboxFiles, putRecord } from '../store/local.ts';
import { mergeFile, type EntriesFile } from '../store/sync.ts';
import { dueFixed, postDue, fixedEntryId, localToday, monthsToCheck, postDate, upcomingFixed } from './fixed.ts';
import type { Entry, Fixed } from '../store/local.ts';
import { TODAY, entry, meta } from './m4.fixture.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const f1: Fixed = { id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: null, active: true, ...live };
const fx = (p: Partial<Fixed>): Fixed => ({ ...f1, ...p });

describe('ids and dates', () => {
  test('TC-M4-P13 localToday is local at 00:30 IST', () => {
    expect(localToday(new Date(2026, 11, 13, 0, 30))).toBe('2026-12-13');
    expect(new Date(2026, 11, 13, 0, 30).toISOString().slice(0, 10)).toBe('2026-12-12'); // the UTC trap this avoids
  });
  test('TC-M4-026', () => expect(fixedEntryId('f-1', '2026-12')).toBe('e-fix-f-1-2026-12'));
  test('TC-M4-027 TC-M4-P13', () => {
    expect(['2026-04', '2027-02', '2028-02'].map((ym) => postDate(fx({ day: 31 }), ym))).toEqual(['2026-04-30', '2027-02-28', '2028-02-29']);
    expect(postDate(fx({ day: 5 }), '2026-12')).toBe('2026-12-05');
  });
  test('monthsToCheck', () => {
    expect(monthsToCheck('2026-12-13')).toEqual(['2026-11', '2026-12']);
    expect(monthsToCheck('2027-01-02')).toEqual(['2026-12', '2027-01']);
  });
});

const m = (...fixed: Fixed[]) => meta(fixed);
const none = () => undefined;
const noLive = () => new Set<string>();
const tomb = (id: string): Entry => entry({ id, date: '2026-12-05', fixedId: 'f-1', deleted: true, updatedAt: 9 });

describe('dueFixed', () => {
  test('TC-M4-028 TC-M4-N10', () => expect(dueFixed(m(f1), none, '2026-12-04', noLive, 'd-A')).toEqual([]));
  test('TC-M4-029', () => expect(dueFixed(m(f1), none, '2026-12-05', noLive, 'd-A')).toEqual([{ id: 'e-fix-f-1-2026-12', date: '2026-12-05', typeId: 't-exp',
    kind: 'expense', catId: 'c-rent', amount: 12000, note: 'House rent', fixedId: 'f-1', person: null, due: null, status: null, settledOn: null,
    updatedAt: 0, deviceId: 'd-A', deleted: false }]));
  test('TC-M4-030 tombstone blocks', () => expect(dueFixed(m(f1), (id) => tomb(id), TODAY, noLive, 'd-A')).toEqual([]));
  test('TC-M4-031 edited record blocks', () =>
    expect(dueFixed(m(f1), (id) => entry({ id, amount: 11000, date: '2026-12-08', fixedId: 'f-1' }), TODAY, noLive, 'd-A')).toEqual([]));
  test('TC-M4-032 live entry with fixedId in month blocks', () =>
    expect(dueFixed(m(f1), none, TODAY, (ym) => new Set(ym === '2026-12' ? ['f-1'] : []), 'd-A')).toEqual([]));
  test('TC-M4-033 TC-M4-N12 paused, deleted, ended, not started', () => {
    for (const f of [fx({ active: false }), fx({ deleted: true }), fx({ from: '2026-06', until: '2026-10' }), fx({ from: '2027-01' })])
      expect(dueFixed(m(f), none, TODAY, noLive, 'd-A')).toEqual([]);
  });
  test('TC-M4-034', () => expect(dueFixed(m(fx({ from: '2026-06' })), none, TODAY, noLive, 'd-A').map((e) => e.id))
    .toEqual(['e-fix-f-1-2026-11', 'e-fix-f-1-2026-12']));
  test('TC-M4-035', () => expect(dueFixed(m(f1), none, '2027-01-02', noLive, 'd-A').map((e) => e.id)).toEqual(['e-fix-f-1-2026-12']));
  test('TC-M4-036 deleted category posts as t-exp', () => {
    const mt = m(fx({ catId: 'c-gone' }));
    expect(dueFixed(mt, none, TODAY, noLive, 'd-A')[0]).toMatchObject({ typeId: 't-exp', catId: 'c-gone' });
    mt.categories = mt.categories.map((c) => (c.id === 'c-rent' ? { ...c, deleted: true } : c));
    expect(dueFixed({ ...mt, fixed: [f1] }, none, TODAY, noLive, 'd-A')[0].typeId).toBe('t-exp');
  });
  test('LLD §7 step 4: an entry moved into Jan blocks Jan own post', () =>
    expect(dueFixed(m(fx({ from: '2026-11', day: 31 })), none, '2027-01-31', (ym) => new Set(ym === '2027-01' ? ['f-1'] : []), 'd-A').map((e) => e.id))
      .toEqual(['e-fix-f-1-2026-12']));
});

describe('upcomingFixed', () => {
  test('TC-M4-037', () => {
    const f2 = fx({ id: 'f-2', name: 'Netflix', day: 10 });
    expect(upcomingFixed(m(fx({ day: 20 }), f2), [], '2026-12', TODAY, (id) => (id === 'e-fix-f-2-2026-12' ? tomb(id) : undefined))
      .map((u) => u.fixed.id)).toEqual(['f-1']);
  });
  test('sorted by day, skips posted and paused, gives the post date', () => {
    const a = fx({ id: 'f-a', day: 28 }), b = fx({ id: 'f-b', day: 31 }), c = fx({ id: 'f-c', day: 15 }), off = fx({ id: 'f-off', active: false });
    const posted = entry({ id: 'e-x', fixedId: 'f-c', date: '2026-12-15' });
    expect(upcomingFixed(m(b, a, c, off), [posted], '2026-12', TODAY, none)).toEqual([{ fixed: a, date: '2026-12-28' }, { fixed: b, date: '2026-12-31' }]);
  });
});

describe('postDue on the store (fake-indexeddb)', () => {
  beforeEach(async () => { await open('t'); await putRecord('fixed', f1); });
  afterEach(() => destroy('t'));
  const A = dueFixed(m(f1), none, '2026-12-05', noLive, 'd-A'), B = dueFixed(m(f1), none, '2026-12-05', noLive, 'd-B');
  const file = (es: Entry[]): EntriesFile => ({ schema: 1, year: 2026, entries: es });
  const NOW = new Date(2026, 11, 13, 12).getTime(); // mergeFile purges old tombstones against `now`

  test('TC-M4-105 TC-M4-112 TC-M4-P12 posts once, queues the year file', async () => {
    expect(await postDue('2026-12-05')).toBe(1);
    expect(await postDue('2026-12-05')).toBe(0);
    const posted = entriesBetween('2026-12-01', '2026-12-31').filter((e) => e.fixedId === 'f-1');
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ id: 'e-fix-f-1-2026-12', updatedAt: 0 });
    expect((await outboxFiles()).map((o) => o.file)).toContain('paisaflow-entries-2026.json');
  });
  test('concurrent postDue posts once', async () => {
    const [a, b] = await Promise.all([postDue('2026-12-05'), postDue('2026-12-05')]);
    expect(a + b).toBe(1);
  });
  test('TC-M4-106 TC-M4-N11 deleted fixed entry is not re-posted', async () => {
    await postDue('2026-12-05');
    await deleteEntry('e-fix-f-1-2026-12');
    expect(await postDue('2026-12-13')).toBe(0);
    expect(getEntry('e-fix-f-1-2026-12')?.deleted).toBe(true);
  });
  test('January lookback respects Dec tombstone', async () => {
    await postDue('2026-12-05');
    await deleteEntry('e-fix-f-1-2026-12');
    expect(await postDue('2027-01-02')).toBe(0);
  });
  test('returns 0, never throws, when the store is closed', async () => {
    await destroy('t');
    await expect(postDue('2026-12-05')).resolves.toBe(0);
  });
  test('TC-M4-107 both devices post offline → one entry', () => expect(mergeFile(file(A), file(B), NOW).entries).toHaveLength(1));
  test('TC-M4-108 tombstone beats a stale post; B does not post again', () => {
    const mg = mergeFile(file([{ ...A[0], deleted: true, updatedAt: 1797000000000 }]), file(B), NOW);
    expect(mg.entries).toHaveLength(1);
    expect(mg.entries[0].deleted).toBe(true);
    expect(dueFixed(m(f1), (id) => mg.entries.find((e) => e.id === id), TODAY, noLive, 'd-B')).toEqual([]);
  });
  test('TC-M4-109 edit beats a later stale post', () =>
    expect(mergeFile(file([{ ...A[0], amount: 11000, updatedAt: 1797000000000 }]), file(B), NOW).entries[0].amount).toBe(11000));
});
