// M4 entry rules (M4-LLD §3, ADR-011). Pure (L2): data in, data out; `today` is always passed in.
import type { Category, Entry, Meta } from '../store/local.ts';

export type Kind = 'expense' | 'income' | 'receivable' | 'payable' | 'saving';
// Form input read by the view: all strings from the DOM (LLD §2).
export interface EntryForm { typeId: string; date: string; catId: string; person: string; due: string; note: string; amount: string }

const isLive = (r: { deleted?: boolean }) => r.deleted !== true;
const kindOf = (meta: Meta | null, typeId: string) => meta?.types.find((t) => t.id === typeId && isLive(t))?.kind;
const isLoanKind = (k?: string | null) => k === 'receivable' || k === 'payable';

// A real local calendar date: matches the pattern and survives a round-trip through new Date(y, m-1, d).
export function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

// LLD §3.2, OP-M4-4: live categories of the Type's kind, in list order.
export function categoriesForType(meta: Meta | null, typeId: string): Category[] {
  const kind = kindOf(meta, typeId);
  return kind ? (meta?.categories ?? []).filter((c) => isLive(c) && c.kind === kind) : [];
}

// LLD §3.3: first failure wins (TRK-09).
export function validateEntry(form: EntryForm, meta: Meta | null): string | null {
  if (!isRealDate(form.date)) return 'Pick a date';
  if (!categoriesForType(meta, form.typeId).some((c) => c.id === form.catId)) return 'Pick a category';
  if (isLoanKind(kindOf(meta, form.typeId)) && !form.person.trim()) return 'Enter a name';
  if (!(Number.isInteger(+form.amount) && +form.amount > 0)) return 'Enter an amount';
  if (form.note.trim().length > 120) return 'Note can be up to 120 characters';
  return null;
}
