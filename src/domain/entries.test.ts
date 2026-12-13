// M4 entries domain (M4-LLD §3). Pure: in-memory data, today passed in (Test-Spec §1).
import { describe, expect, test } from 'vitest';
import { applyEdit, buildEntry, categoriesForType, filterEntries, groupByDay, loanLists, loanState, loanTotals, monthTotals, normaliseStatus, validateEntry, ymOf, yearOf, type EntryForm } from './entries.ts';
import { TODAY, entry, meta } from './m4.fixture.ts';
import type { Entry } from '../store/local.ts';

const ok: EntryForm = { typeId: 't-exp', date: '2026-12-10', catId: 'c-food', person: '', due: '', note: '', amount: '450' };

describe('validateEntry / categoriesForType', () => {
  test('TC-M4-001/002 TC-M4-N04', () => { for (const date of ['', '2026-02-30']) expect(validateEntry({ ...ok, date }, meta())).toBe('Pick a date'); });
  test('TC-M4-003 TC-M4-N02', () => expect(validateEntry({ ...ok, catId: '' }, meta())).toBe('Pick a category'));
  test('TC-M4-004 TC-M4-N03', () => expect(validateEntry({ ...ok, typeId: 't-inc' }, meta())).toBe('Pick a category'));
  test('TC-M4-005/006 TC-M4-N01', () => { for (const amount of ['', '0', '-5', '12.5']) expect(validateEntry({ ...ok, amount }, meta())).toBe('Enter an amount'); });
  test('TC-M4-007 TC-M4-N05', () => expect(validateEntry({ ...ok, typeId: 't-rcv', catId: 'c-hand-loan-given', person: '  ' }, meta())).toBe('Enter a name'));
  test('TC-M4-008 TC-M4-N06 TC-M4-P04', () => {
    expect(validateEntry({ ...ok, note: 'x'.repeat(121) }, meta())).toBe('Note can be up to 120 characters');
    expect(validateEntry({ ...ok, note: 'x'.repeat(120) }, meta())).toBeNull();
  });
  test('TC-M4-009 TC-M4-N07', () => expect(validateEntry({ ...ok, catId: '', amount: '' }, meta())).toBe('Pick a category'));
  test('TC-M4-010 TC-M4-P03', () => expect(categoriesForType(meta(), 't-7f3a').map((c) => c.id)).toEqual(['c-salary']));
  test('deleted category and unknown type are not offered', () => {
    const m = meta();
    m.categories = m.categories.map((c) => (c.id === 'c-food' ? { ...c, deleted: true } : c));
    expect(categoriesForType(m, 't-exp').map((c) => c.id)).toEqual(['c-rent']);
    expect(categoriesForType(m, 't-none')).toEqual([]);
    expect(validateEntry(ok, m)).toBe('Pick a category');
  });
});

const form = (e: Entry): EntryForm => ({ typeId: e.typeId ?? '', date: e.date, catId: e.catId ?? '', person: e.person ?? '', due: e.due ?? '',
  note: e.note ?? '', amount: String(e.amount) });
const old = entry({ id: 'e-old', amount: 450, catId: 'c-rent', fixedId: 'f-1' });
const dec30 = entry({ id: 'e-dec30', date: '2026-12-30' });
const loanE = (p: Partial<Entry> = {}) => entry({ id: 'e-loan', typeId: 't-rcv', kind: 'receivable', catId: 'c-hand-loan-given', person: 'Ravi', status: 'open', ...p });

describe('buildEntry / applyEdit / normaliseStatus', () => {
  test('TC-M4-011 TC-M4-P01', () => {
    const e = buildEntry({ ...ok, note: ' Dinner ' }, meta());
    expect(e).toMatchObject({ kind: 'expense', amount: 450, note: 'Dinner', person: null, due: null, status: null, settledOn: null, fixedId: null, deleted: false });
    expect(e.id).toMatch(/^e-/);
  });
  test('TC-M4-012 TC-M4-P02', () => expect(buildEntry({ ...ok, typeId: 't-rcv', catId: 'c-hand-loan-given', person: ' Ravi ' }, meta()))
    .toMatchObject({ kind: 'receivable', status: 'open', due: null, person: 'Ravi' }));
  test('TC-M4-013 TC-M4-P05', () => expect(applyEdit(old, { ...form(old), amount: '500' }, meta()))
    .toMatchObject({ deleteId: null, put: { id: old.id, amount: 500, fixedId: 'f-1' } }));
  test('TC-M4-014 TC-M4-P06', () => {
    const r = applyEdit(dec30, { ...form(dec30), date: '2027-01-02' }, meta());
    expect(r.put.id).not.toBe(dec30.id); expect(r.put.id).toMatch(/^e-/); expect(r.put.date).toBe('2027-01-02'); expect(r.deleteId).toBe(dec30.id);
  });
  test('TC-M4-015 settled loan keeps status and settledOn', () => {
    const s = loanE({ status: 'settled', settledOn: '2026-12-11' });
    expect(applyEdit(s, { ...form(s), note: 'lunch' }, meta()).put).toMatchObject({ status: 'settled', settledOn: '2026-12-11', note: 'lunch' });
  });
  test('TC-M4-016 loan → expense clears loan fields', () => {
    const s = loanE({ status: 'settled', settledOn: '2026-12-11', due: '2026-12-20' });
    expect(applyEdit(s, { ...form(s), typeId: 't-exp', catId: 'c-food' }, meta()).put)
      .toMatchObject({ kind: 'expense', person: null, due: null, status: null, settledOn: null });
  });
  test('expense → loan opens it', () => expect(applyEdit(old, { ...form(old), typeId: 't-pay', catId: 'c-borrowed', person: 'Anu' }, meta()).put)
    .toMatchObject({ kind: 'payable', status: 'open', person: 'Anu', settledOn: null }));
  test('TC-M4-017 pending → open; null loan status → open; non-loan status → null', () => {
    expect(normaliseStatus(loanE({ status: 'pending' })).status).toBe('open');
    expect(normaliseStatus(loanE({ status: null })).status).toBe('open');
    expect(normaliseStatus(loanE({ status: 'settled' })).status).toBe('settled');
    expect(normaliseStatus(entry({ id: 'x', status: 'open' })).status).toBeNull();
  });
  test('yearOf / ymOf', () => { expect(yearOf('2027-01-02')).toBe(2027); expect(ymOf('2027-01-02')).toBe('2027-01'); });
});

const loan = (p: Partial<Entry> = {}) => loanE({ date: '2026-12-01', ...p });
const l = (id: string, due: string | null) => loan({ id, due });
const settled = (id: string, settledOn = '2026-12-01') => loan({ id, status: 'settled', settledOn });

describe('loans', () => {
  test('TC-M4-018', () => expect(loanState(loan({ due: '2026-12-20' }), TODAY)).toBe('pending'));
  test('TC-M4-019', () => expect(loanState(loan({ due: '2026-12-10' }), TODAY)).toBe('overdue'));
  test('TC-M4-020 TC-M4-N09', () => expect(loanState(loan({ due: null, date: '2024-01-01' }), TODAY)).toBe('pending'));
  test('TC-M4-021', () => expect(loanState(loan({ status: 'settled', due: '2026-01-01' }), TODAY)).toBe('settled'));
  test('loanState is null for non-loans; due today is not overdue', () => {
    expect(loanState(entry({ id: 'x' }), TODAY)).toBeNull();
    expect(loanState(loan({ due: TODAY }), TODAY)).toBe('pending');
  });
  test('TC-M4-023', () => {
    const r = loanLists([l('e-20', '2026-12-20'), l('e-none', null), l('e-15', '2026-12-15'), settled('e-s'), settled('e-s2', '2026-12-05'),
      { ...l('e-p', '2026-12-25'), kind: 'payable' }], TODAY);
    expect(r.receive.map((e) => e.id)).toEqual(['e-15', 'e-20', 'e-none', 'e-s2', 'e-s']);
    expect(r.pay.map((e) => e.id)).toEqual(['e-p']);
  });
  test('loanTotals', () => {
    const rcv = loan({ id: 'r', amount: 2000, due: '2026-12-20' }), pay = loan({ id: 'p', kind: 'payable', amount: 500, due: '2026-12-15' });
    const paid = loan({ id: 'ps', kind: 'payable', amount: 1000, status: 'settled', due: '2026-12-01' });
    expect(loanTotals([rcv, pay, paid])).toEqual({ toReceive: 2000, toPay: 500, net: 1500, nReceive: 1, nPay: 1, nextDue: '2026-12-15' });
    expect(loanTotals([paid]).nextDue).toBeNull();
  });
});

describe('month list', () => {
  test('TC-M4-022', () => {
    const dec = [entry({ id: 'i', kind: 'income', typeId: 't-inc', catId: 'c-salary', amount: 50000 }), entry({ id: 'x', amount: 3000 }),
      entry({ id: 'f', amount: 12000, fixedId: 'f-1', catId: 'c-rent' }), entry({ id: 's', kind: 'saving', amount: 5000 })];
    const all = [...dec, loan({ id: 'r', amount: 2000, date: '2025-06-01' }), loan({ id: 'p', kind: 'payable', amount: 1000, status: 'settled' })];
    expect(monthTotals(dec, all, TODAY)).toEqual({ income: 50000, spent: 15000, toReceive: 2000, toPay: 0 });
  });
  test('TC-M4-024', () => {
    const d = (id: string, date: string, amount: number, updatedAt = 1) => entry({ id, date, amount, updatedAt });
    const g = groupByDay([d('a', '2026-12-03', 100), d('b', '2026-12-10', 200, 1), d('c', '2026-12-10', 300, 9), d('i', '2026-12-10', 999),
      d('e', '2026-12-05', 50)].map((e) => (e.id === 'i' ? { ...e, kind: 'income' } : e)));
    expect(g.map((x) => x.date)).toEqual(['2026-12-10', '2026-12-05', '2026-12-03']);
    expect(g[0].spent).toBe(500);
    expect(g[0].entries[0].id).toBe('c'); // newest change first within a day
  });
  test('TC-M4-025 TC-M4-P11', () => {
    const cats = meta().categories;
    const list = [entry({ id: 'e-food', catId: 'c-food' }), entry({ id: 'e-rent', catId: 'c-rent', typeId: 't-exp' }),
      entry({ id: 'e-note-ravi', catId: 'c-rent', note: 'Lunch with Ravi' }), loan({ id: 'e-person-ravi', person: 'ravi K' })];
    expect(filterEntries(list, { typeId: '', catId: 'c-food', q: '' }, cats).map((e) => e.id)).toEqual(['e-food']);
    expect(filterEntries(list, { typeId: '', catId: '', q: ' RAVI ' }, cats).map((e) => e.id)).toEqual(['e-note-ravi', 'e-person-ravi']);
    expect(filterEntries(list, { typeId: 't-rcv', catId: '', q: '' }, cats).map((e) => e.id)).toEqual(['e-person-ravi']);
    expect(filterEntries(list, { typeId: '', catId: '', q: 'hand loan' }, cats).map((e) => e.id)).toEqual(['e-person-ravi']); // category name
  });
});
