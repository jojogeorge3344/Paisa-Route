// M4 entries domain (M4-LLD §3). Pure: in-memory data, today passed in (Test-Spec §1).
import { describe, expect, test } from 'vitest';
import { categoriesForType, validateEntry, type EntryForm } from './entries.ts';
import { meta } from './m4.fixture.ts';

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
