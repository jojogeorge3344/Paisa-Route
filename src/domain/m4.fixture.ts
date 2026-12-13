// M4 Test-Spec seed meta (Test-Spec preamble, M6-LLD §2.2 ids). Imported by tests only.
import type { Category, Entry, Fixed, Meta, TypeRec } from '../store/local.ts';

export const TODAY = '2026-12-13';
const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };

const type = (id: string, name: string, kind: string): TypeRec => ({ id, name, kind, ...live });
const cat = (id: string, name: string, typeId: string, kind: string): Category => ({ id, name, typeId, kind, ...live });

export const meta = (fixed: Fixed[] = []): Meta => ({
  types: [type('t-exp', 'Expense', 'expense'), type('t-inc', 'Income', 'income'), type('t-rcv', 'To receive', 'receivable'),
    type('t-pay', 'To pay', 'payable'), type('t-7f3a', 'Side income', 'income')],
  categories: [cat('c-food', 'Food', 't-exp', 'expense'), cat('c-rent', 'Rent', 't-exp', 'expense'), cat('c-salary', 'Salary', 't-inc', 'income'),
    cat('c-hand-loan-given', 'Hand loan given', 't-rcv', 'receivable'), cat('c-borrowed', 'Borrowed', 't-pay', 'payable')],
  fixed, budgets: [],
});

export const entry = (p: Partial<Entry> & { id: string }): Entry => ({
  date: '2026-12-10', typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 100, note: '', fixedId: null,
  person: null, due: null, status: null, settledOn: null, ...live, ...p,
});
