// M6 settings rules (M6-LLD §2–§3). Pure: no DOM, no IndexedDB, no network.
import { describe, it, expect } from 'vitest';
import { mergeOne, mergeFile, type MetaFile } from '../store/sync.ts';
import type { Entry } from '../store/local.ts';
import { SEED_IDS } from '../config.ts';
import { SEED_TYPES, SEED_CATEGORIES, seedMeta, BEHAV, CURRENCIES, splitTotal, catLabel, validateFixed, type FixedForm,
  validateCategory, validateType, canDeleteType, type CategoryForm, cascadeType, cascadeCategory, buildSampleData } from './settings.ts';

const seed = seedMeta();

describe('seeds and constants', () => {
  it('TC-M6-001 seedMeta: fixed ids, kinds match types, stable', () => {
    const a = seedMeta(), b = seedMeta();
    expect(a.types.map((t) => [t.id, t.name])).toEqual([['t-exp', 'Expense'], ['t-inc', 'Income'], ['t-rcv', 'To receive'], ['t-pay', 'To pay'], ['t-sav', 'Saving']]);
    expect(a.categories).toHaveLength(16);
    expect(a.categories.map((c) => c.id)).toEqual(expect.arrayContaining(['c-rent', 'c-food', 'c-sip', 'c-salary']));
    for (const c of a.categories) expect(c.kind).toBe(a.types.find((t) => t.id === c.typeId)!.kind);
    expect([...a.types, ...a.categories].every((r) => r.updatedAt === 0 && r.deviceId === 'seed' && r.deleted === false)).toBe(true);
    expect(b).toEqual(a);
    a.types[0].name = 'x';
    expect(seedMeta().types[0].name).toBe('Expense'); // deep copy
  });

  it('TC-M6-001 seed ids equal M7 SEED_IDS', () =>
    expect(new Set([...SEED_TYPES, ...SEED_CATEGORIES].map((r) => r.id))).toEqual(SEED_IDS));

  it('TC-M6-001 whole §2.2 table', () => {
    expect(SEED_TYPES.map((t) => [t.id, t.kind, t.color])).toEqual([['t-exp', 'expense', '#1240E0'], ['t-inc', 'income', '#2F9E44'],
      ['t-rcv', 'receivable', '#7048E8'], ['t-pay', 'payable', '#E8590C'], ['t-sav', 'saving', '#087F5B']]);
    expect(SEED_CATEGORIES.map((c) => [c.id, c.name, c.typeId, c.grp, c.pct, c.color])).toEqual([
      ['c-rent', 'Rent', 't-exp', 'need', 0, '#3B5BDB'], ['c-loan-emi', 'Loan EMI', 't-exp', 'need', 0, '#E03131'],
      ['c-food', 'Food', 't-exp', 'need', 18, '#F08C00'], ['c-petrol', 'Petrol', 't-exp', 'need', 9, '#0CA678'],
      ['c-car-service', 'Car service', 't-exp', 'need', 6, '#7048E8'], ['c-mobile-recharge', 'Mobile recharge', 't-exp', 'need', 3, '#5C7CFA'],
      ['c-electricity', 'Electricity', 't-exp', 'need', 3, '#1098AD'], ['c-shopping', 'Shopping', 't-exp', 'want', 10, '#D6336C'],
      ['c-entertainment', 'Entertainment', 't-exp', 'want', 6, '#E8590C'], ['c-medical-misc', 'Medical & misc', 't-exp', 'want', 5, '#12B886'],
      ['c-emergency-fund', 'Emergency fund', 't-sav', 'save', 13, '#2F9E44'], ['c-sip', 'Investments / SIP', 't-sav', 'save', 27, '#087F5B'],
      ['c-salary', 'Salary', 't-inc', null, 0, '#2F9E44'], ['c-bonus-extra-income', 'Bonus / extra income', 't-inc', null, 0, '#37B24D'],
      ['c-hand-loan-given', 'Hand loan given', 't-rcv', null, 0, '#7048E8'], ['c-borrowed', 'Borrowed', 't-pay', null, 0, '#F08C00']]);
    expect(Object.keys(BEHAV)).toEqual(['expense', 'income', 'receivable', 'payable', 'saving']);
    expect(BEHAV.payable).toBe('To pay — money you borrowed');
    expect(CURRENCIES).toEqual(['₹', '$', '€', 'AED', '£']);
  });

  it('TC-M6-002 splitTotal 100, then 94 with c-car-service tombstoned', () => {
    expect(splitTotal(seed.categories)).toBe(100);
    expect(splitTotal(seed.categories.map((c) => (c.id === 'c-car-service' ? { ...c, deleted: true } : c)))).toBe(94);
  });

  it('TC-M6-011 catLabel', () => {
    expect(catLabel('c-food', seed.categories)).toBe('Food');
    expect(catLabel('c-food', seed.categories.map((c) => ({ ...c, deleted: true })))).toBe('Uncategorised');
    expect(catLabel('c-gone', seed.categories)).toBe('Uncategorised');
  });
});

describe('validateFixed', () => {
  const cats = seed.categories;
  const ok: FixedForm = { name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: '', active: true };
  it.each([{ name: '' }, { name: '   ' }, { amount: 0 }, { amount: '-3' }, { from: '' }])('TC-M6-003 TC-M6-N01 %o → required message', (p) =>
    expect(validateFixed({ ...ok, ...p }, cats)).toEqual({ ok: false, msg: 'Fill in name, amount and start month' }));
  it('TC-M6-004 TC-M6-N02 until before from', () => {
    expect(validateFixed({ ...ok, until: '2026-11' }, cats)).toEqual({ ok: false, msg: 'End month is before the start month' });
    expect(validateFixed({ ...ok, until: '2026-12' }, cats)).toMatchObject({ ok: true, rec: { until: '2026-12' } });
    expect(validateFixed({ ...ok, until: '' }, cats)).toMatchObject({ ok: true, rec: { until: null } });
  });
  it.each(['Dec 2026', '12/2026', '2026-13', '2026-00'])('TC-M6-003 text-box month %s is never accepted', (bad) => {
    expect(validateFixed({ ...ok, from: bad }, cats)).toEqual({ ok: false, msg: 'Fill in name, amount and start month' });
    expect(validateFixed({ ...ok, until: bad }, cats)).toEqual({ ok: false });
  });
  it('TC-M6-005 TC-M6-P03 clean-up', () => {
    expect(validateFixed({ ...ok, name: '  Car EMI  ', amount: '9500.6', day: 45 }, cats)).toEqual({ ok: true,
      rec: { name: 'Car EMI', catId: 'c-rent', amount: 9501, day: 31, from: '2026-12', until: null, active: true } });
    expect(validateFixed({ ...ok, day: '' }, cats)).toMatchObject({ rec: { day: 1 } });
    expect(validateFixed({ ...ok, day: -4, active: false }, cats)).toMatchObject({ rec: { day: 1, active: false } });
  });
  it('TC-M6-005 catId not a live expense category → first live expense category', () => {
    expect(validateFixed({ ...ok, catId: 'c-salary' }, cats)).toMatchObject({ rec: { catId: 'c-rent' } });
    expect(validateFixed({ ...ok, catId: 'c-rent' }, cats.map((c) => (c.id === 'c-rent' ? { ...c, deleted: true } : c)))).toMatchObject({ rec: { catId: 'c-loan-emi' } });
  });
});

describe('validateCategory / validateType / canDeleteType', () => {
  const cats = seed.categories, types = seed.types;
  const f: CategoryForm = { name: 'Gym', typeId: 't-exp', grp: 'want', pct: 5, color: '#123456' };
  const gymTomb = { ...cats[0], id: 'c-gym', name: 'Gym', deleted: true };
  it('TC-M6-006 TC-M6-N04 TC-M6-P06 duplicate category', () => {
    expect(validateCategory({ ...f, name: '  food ' }, cats, types)).toEqual({ ok: false, msg: 'That category already exists' });
    expect(validateCategory({ ...f, name: 'Food' }, cats, types, 'c-food').ok).toBe(true);
    expect(validateCategory({ ...f, name: 'Gym' }, [...cats, gymTomb], types).ok).toBe(true);
    expect(validateCategory({ ...f, name: '   ' }, cats, types)).toEqual({ ok: false });
    expect(validateCategory(f, cats, types)).toEqual({ ok: true, rec: { name: 'Gym', typeId: 't-exp', kind: 'expense', grp: 'want', pct: 5, color: '#123456' } });
  });
  it('TC-M6-007 TC-M6-N05 grp, pct, colour', () => {
    expect(validateCategory({ ...f, grp: '', pct: 140 }, cats, types)).toMatchObject({ rec: { grp: 'need', pct: 100 } });
    expect(validateCategory({ ...f, typeId: 't-inc', grp: 'want', pct: 20 }, cats, types)).toMatchObject({ rec: { grp: null, pct: 0, kind: 'income', typeId: 't-inc' } });
    expect(validateCategory({ ...f, pct: '-5', color: 'red' }, cats, types)).toMatchObject({ rec: { pct: 0, color: '#1240E0' } });
    expect(validateCategory({ ...f, pct: '12.6' }, cats, types)).toMatchObject({ rec: { pct: 13 } }); // rounds, not truncates
    expect(validateCategory({ ...f, typeId: 't-gone' }, cats, types)).toMatchObject({ rec: { typeId: 't-exp', kind: 'expense' } });
  });
  it('TC-M6-008 TC-M6-N06 type', () => {
    expect(validateType({ name: 'EXPENSE', kind: 'expense', color: '#123456' }, types)).toEqual({ ok: false, msg: 'That type already exists' });
    expect(validateType({ name: 'Expense', kind: 'payable', color: '#123456' }, types, 't-exp').ok).toBe(true);
    expect(validateType({ name: 'Refund', kind: 'foo', color: 'x' }, types)).toEqual({ ok: true, rec: { name: 'Refund', kind: 'expense', color: '#1240E0' } });
    expect(validateType({ name: ' ', kind: 'income', color: '#123456' }, types)).toEqual({ ok: false });
  });
  it('TC-M6-009 TC-M6-N07 last live type', () =>
    expect(canDeleteType('t-exp', [types[0], { ...types[1], deleted: true }], [])).toEqual({ ok: false, msg: 'Keep at least one type' }));
  it('TC-M6-010 TC-M6-N08 type in use', () => {
    expect(canDeleteType('t-exp', types, cats)).toEqual({ ok: false, msg: '“{name}” · categories: {n} · change their type first', vars: { name: 'Expense', n: 10 } });
    expect(canDeleteType('t-exp', types, cats.map((c) => ({ ...c, deleted: true })))).toEqual({ ok: true });
  });
});

describe('cascades and seed merge (ADR-015, ADR-018)', () => {
  const live = { updatedAt: 3, deviceId: 'd-a', deleted: false };
  const t9c1d = { id: 't-9c1d', name: 'Rent out', kind: 'expense', color: '#123456', ...live };
  const cat2b9e = { id: 'c-2b9e', name: 'Flat', typeId: 't-9c1d', kind: 'expense', grp: 'need', pct: 0, color: '#123456', ...live };
  const ent = (p: Partial<Entry>): Entry => ({ id: 'e', date: '2026-12-01', typeId: 't-9c1d', kind: 'expense', catId: 'c-2b9e', amount: 100, status: null, ...live, ...p });
  const e1 = ent({ id: 'e1' }), e2 = ent({ id: 'e2', catId: 'c-other' }), unrelated = ent({ id: 'e3', typeId: 't-exp', catId: 'c-food' });
  it('TC-M6-012 cascadeType expense → payable', () => {
    const r = cascadeType({ ...t9c1d, kind: 'payable' }, [cat2b9e, ...seed.categories], [e1, e2, unrelated, ent({ id: 'e4', deleted: true })]);
    expect(r.cats).toEqual([{ ...cat2b9e, kind: 'payable' }]);
    expect(r.entries).toEqual([{ ...e1, kind: 'payable', status: 'open' }, { ...e2, kind: 'payable', status: 'open' }]);
    expect(e1.kind).toBe('expense'); // no mutation
    expect(cascadeType(t9c1d, [cat2b9e], [e1])).toEqual({ cats: [], entries: [] });
  });
  it('TC-M6-013 cascadeCategory t-exp → t-inc', () => {
    const food = { ...seed.categories.find((c) => c.id === 'c-food')!, typeId: 't-inc', kind: 'income' };
    const a = ent({ id: 'a', typeId: 't-exp', catId: 'c-food' }), tomb = ent({ id: 'b', typeId: 't-exp', catId: 'c-food', deleted: true });
    expect(cascadeCategory(food, [a, tomb, ent({ id: 'c', catId: 'c-rent' })])).toEqual([{ ...a, typeId: 't-inc', kind: 'income', status: null }]);
    expect(cascadeCategory(food, [{ ...a, typeId: 't-inc', kind: 'income' }])).toEqual([]);
  });
  const food = seed.categories.find((c) => c.id === 'c-food')!;
  it('TC-M6-014 seed tombstone beats re-seed', () =>
    expect(mergeOne({ ...food, deleted: true, updatedAt: 5, deviceId: 'd-a' }, food)).toMatchObject({ deleted: true }));
  const metaOf = (p: Partial<MetaFile> = {}): MetaFile => ({ schema: 1, ...seedMeta(), fixed: [], budgets: [], ...p });
  it('TC-M6-108 rename beats seed', () => {
    const a = metaOf({ categories: seedMeta().categories.map((c) => (c.id === 'c-food' ? { ...c, name: 'Groceries', updatedAt: 7, deviceId: 'd-a' } : c)) });
    const m = mergeFile(metaOf(), a);
    expect(m.categories.filter((c) => c.id === 'c-food')).toEqual([expect.objectContaining({ name: 'Groceries' })]);
  });
  it('TC-M6-109 two offline onboardings → 5 types, 16 categories', () => {
    const m = mergeFile(metaOf(), metaOf());
    expect([m.types.length, m.categories.length]).toEqual([5, 16]);
  });
});

describe('buildSampleData (PRF-03, OP-M6-7)', () => {
  it('TC-M6-116 TC-M6-P13 current and previous month, seed categories, random ids', () => {
    const s = buildSampleData('2026-12-13', seed.categories);
    expect(s.fixed.map((f) => [f.name, f.catId, f.amount, f.day, f.from, f.active])).toEqual([
      ['House rent', 'c-rent', 15000, 5, '2026-11', true], ['Car loan EMI', 'c-loan-emi', 9500, 7, '2026-11', true]]);
    expect(s.fixed.every((f) => /^f-[0-9a-f-]{36}$/.test(f.id))).toBe(true);
    expect(s.entries.length).toBeGreaterThan(10);
    expect(s.entries.every((e) => /^2026-1[12]-\d\d$/.test(e.date) && e.date <= '2026-12-13' && Number.isInteger(e.amount) && e.amount > 0)).toBe(true);
    expect(new Set(s.entries.map((e) => e.catId))).toEqual(new Set(['c-food', 'c-petrol', 'c-shopping', 'c-salary', 'c-hand-loan-given']));
    expect(new Set(s.entries.map((e) => e.id)).size).toBe(s.entries.length);
    for (const e of s.entries) {
      const c = seed.categories.find((x) => x.id === e.catId)!;
      expect([e.typeId, e.kind, e.deleted]).toEqual([c.typeId, c.kind, false]);
    }
    expect(s.entries.filter((e) => e.kind === 'receivable')).toEqual([expect.objectContaining({ status: 'open', person: expect.any(String) })]);
    expect(s.entries.filter((e) => e.catId === 'c-salary').map((e) => e.date)).toEqual(['2026-11-01', '2026-12-01']);
  });
  it('TC-M6-116 skips categories that are not live', () => {
    const cats = seed.categories.map((c) => (c.id === 'c-food' || c.id === 'c-rent' ? { ...c, deleted: true } : c));
    const s = buildSampleData('2026-12-13', cats);
    expect(s.entries.some((e) => e.catId === 'c-food')).toBe(false);
    expect(s.fixed.map((f) => f.catId)).toEqual(['c-loan-emi']);
  });
  it('TC-M6-116 January: previous month is December of the year before', () => {
    const s = buildSampleData('2027-01-02', seed.categories);
    expect(new Set(s.entries.map((e) => e.date.slice(0, 7)))).toEqual(new Set(['2026-12', '2027-01']));
    expect(s.entries.every((e) => e.date <= '2027-01-02')).toBe(true);
  });
});
