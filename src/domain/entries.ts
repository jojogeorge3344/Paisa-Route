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

export const newEntryId = (): string => 'e-' + crypto.randomUUID(); // DP §5.2: never reused
export const yearOf = (date: string): number => +date.slice(0, 4);
export const ymOf = (date: string): string => date.slice(0, 7);

// Fields shared by Add and Edit; due is optional and dropped unless a real date (LLD §3.3).
function fromForm(form: EntryForm, meta: Meta | null) {
  const kind = kindOf(meta, form.typeId) ?? 'expense', loan = isLoanKind(kind);
  return { date: form.date, typeId: form.typeId, kind, catId: form.catId, amount: +form.amount, note: form.note.trim(),
    person: loan ? form.person.trim() : null, due: loan && isRealDate(form.due) ? form.due : null, loan };
}

// LLD §3.4. updatedAt/deviceId are placeholders: putEntry's stamp() overwrites them.
export function buildEntry(form: EntryForm, meta: Meta | null): Entry {
  const { loan, ...f } = fromForm(form, meta);
  return { id: newEntryId(), ...f, fixedId: null, status: loan ? 'open' : null, settledOn: null, updatedAt: 0, deviceId: '', deleted: false };
}

// LLD §3.5, ADR-011: a year change gets a new id; the caller then uses moveEntry(old, put).
export function applyEdit(old: Entry, form: EntryForm, meta: Meta | null): { put: Entry; deleteId: string | null } {
  const { loan, ...f } = fromForm(form, meta);
  const status = loan ? (isLoanKind(old.kind) ? normaliseStatus(old).status : 'open') : null;
  const put: Entry = { ...old, ...f, status, settledOn: status === 'settled' ? old.settledOn ?? null : null };
  if (yearOf(put.date) !== yearOf(old.date)) return { put: { ...put, id: newEntryId() }, deleteId: old.id };
  return { put, deleteId: null };
}

// LLD §3.6, OP-M4-1: loans read as open | settled; anything else on a loan is open; non-loans have no status.
export const normaliseStatus = (e: Entry): Entry =>
  ({ ...e, status: isLoanKind(e.kind) ? (e.status === 'settled' ? 'settled' : 'open') : null });

// LLD §3.7, WF-04: dates compare as YYYY-MM-DD strings; no due date is never overdue (OP-M4-2).
export function loanState(e: Entry, today: string): 'pending' | 'overdue' | 'settled' | null {
  if (!isLoanKind(e.kind)) return null;
  if (e.status === 'settled') return 'settled';
  return e.due && e.due < today ? 'overdue' : 'pending';
}

// Open = live loan not settled (a stray 'pending' or null counts as open, OP-M4-1).
const openLoans = (all: Entry[], kind: string) => all.filter((e) => isLive(e) && e.kind === kind && e.status !== 'settled');
const sum = (es: Entry[]) => es.reduce((s, e) => s + e.amount, 0);

// LLD §3.9: nextDue = earliest due among open loans, else null (D-25).
export function loanTotals(allLive: Entry[]) {
  const r = openLoans(allLive, 'receivable'), p = openLoans(allLive, 'payable');
  const dues = [...r, ...p].map((e) => e.due).filter((d): d is string => !!d).sort();
  const toReceive = sum(r), toPay = sum(p);
  return { toReceive, toPay, net: toReceive - toPay, nReceive: r.length, nPay: p.length, nextDue: dues[0] ?? null };
}

// LLD §3.10: open by due ascending (no due last), then settled by settledOn descending.
export function loanLists(allLive: Entry[], _today: string): { receive: Entry[]; pay: Entry[] } {
  const list = (kind: string) => {
    const mine = allLive.filter((e) => isLive(e) && e.kind === kind);
    const open = mine.filter((e) => e.status !== 'settled').sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'));
    const done = mine.filter((e) => e.status === 'settled').sort((a, b) => (b.settledOn ?? '').localeCompare(a.settledOn ?? ''));
    return [...open, ...done];
  };
  return { receive: list('receivable'), pay: list('payable') };
}

// LLD §3.8, OP-M4-3: income/spent are this month; to receive / to pay are all open loans, all time. Savings are not shown.
export function monthTotals(monthEntries: Entry[], allLive: Entry[], _today: string) {
  const live = monthEntries.filter(isLive), { toReceive, toPay } = loanTotals(allLive);
  return { income: sum(live.filter((e) => e.kind === 'income')), spent: sum(live.filter((e) => e.kind === 'expense')), toReceive, toPay };
}

// LLD §3.11: days newest first; inside a day newest change first; spent = expenses of that day.
export function groupByDay(monthEntries: Entry[]): { date: string; entries: Entry[]; spent: number }[] {
  const days = new Map<string, Entry[]>();
  for (const e of monthEntries) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  return [...days.keys()].sort().reverse().map((date) => {
    const entries = days.get(date)!.sort((a, b) => b.updatedAt - a.updatedAt);
    return { date, entries, spent: sum(entries.filter((e) => e.kind === 'expense')) };
  });
}

// LLD §3.12 (D-22): empty filter = all; q matches note, person or category name, trimmed and case-insensitive.
export function filterEntries(list: Entry[], f: { typeId: string; catId: string; q: string }, categories: Category[]): Entry[] {
  const q = f.q.trim().toLowerCase();
  const catName = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
  return list.filter((e) => (!f.typeId || e.typeId === f.typeId) && (!f.catId || e.catId === f.catId)
    && (!q || [e.note, e.person, catName.get(e.catId ?? '')].some((s) => s?.toLowerCase().includes(q))));
}
