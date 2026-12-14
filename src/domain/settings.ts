// M6 settings rules (M6-LLD §2–§3, ADR-015). Pure (L2): data in, data out.
import type { Category, Entry, Fixed, TypeRec } from '../store/local.ts';
import { newEntryId, normaliseStatus, type Kind } from './entries.ts';
import { daysInMonth, isLive, isYm } from './budget.ts';
import { t } from '../i18n/translate.ts';

const S = { updatedAt: 0, deviceId: 'seed', deleted: false };
const ty = (id: string, name: string, kind: Kind, color: string): TypeRec => ({ id, name, kind, color, ...S });

// §2.2: fixed ids (= config SEED_IDS), updatedAt 0 so any user edit wins the merge.
export const SEED_TYPES: readonly TypeRec[] = [
  ty('t-exp', 'Expense', 'expense', '#1240E0'), ty('t-inc', 'Income', 'income', '#2F9E44'), ty('t-rcv', 'To receive', 'receivable', '#7048E8'),
  ty('t-pay', 'To pay', 'payable', '#E8590C'), ty('t-sav', 'Saving', 'saving', '#087F5B'),
];
const KIND: Record<string, string> = Object.fromEntries(SEED_TYPES.map((x) => [x.id, x.kind]));
const ca = (id: string, name: string, typeId: string, grp: string | null, pct: number, color: string): Category =>
  ({ id, name, typeId, kind: KIND[typeId], grp, pct, color, ...S });

export const SEED_CATEGORIES: readonly Category[] = [
  ca('c-rent', 'Rent', 't-exp', 'need', 0, '#3B5BDB'), ca('c-loan-emi', 'Loan EMI', 't-exp', 'need', 0, '#E03131'),
  ca('c-food', 'Food', 't-exp', 'need', 18, '#F08C00'), ca('c-petrol', 'Petrol', 't-exp', 'need', 9, '#0CA678'),
  ca('c-car-service', 'Car service', 't-exp', 'need', 6, '#7048E8'), ca('c-mobile-recharge', 'Mobile recharge', 't-exp', 'need', 3, '#5C7CFA'),
  ca('c-electricity', 'Electricity', 't-exp', 'need', 3, '#1098AD'), ca('c-shopping', 'Shopping', 't-exp', 'want', 10, '#D6336C'),
  ca('c-entertainment', 'Entertainment', 't-exp', 'want', 6, '#E8590C'), ca('c-medical-misc', 'Medical & misc', 't-exp', 'want', 5, '#12B886'),
  ca('c-emergency-fund', 'Emergency fund', 't-sav', 'save', 13, '#2F9E44'), ca('c-sip', 'Investments / SIP', 't-sav', 'save', 27, '#087F5B'),
  ca('c-salary', 'Salary', 't-inc', null, 0, '#2F9E44'), ca('c-bonus-extra-income', 'Bonus / extra income', 't-inc', null, 0, '#37B24D'),
  ca('c-hand-loan-given', 'Hand loan given', 't-rcv', null, 0, '#7048E8'), ca('c-borrowed', 'Borrowed', 't-pay', null, 0, '#F08C00'),
];

export const seedMeta = (): { types: TypeRec[]; categories: Category[] } =>
  structuredClone({ types: [...SEED_TYPES], categories: [...SEED_CATEGORIES] });

// FRD §9.3, order kept.
export const BEHAV: Record<Kind, string> = {
  expense: 'Expense — money out', income: 'Income — money in', receivable: 'To receive — money you lent',
  payable: 'To pay — money you borrowed', saving: 'Saving — money set aside',
};
export const CURRENCIES = ['₹', '$', '€', 'AED', '£'] as const;

const flex = (kind?: string) => kind === 'expense' || kind === 'saving';

// §3.5 (CAT-02): Σ pct of live expense/saving categories.
export const splitTotal = (categories: Category[]): number =>
  categories.filter((c) => isLive(c) && flex(c.kind)).reduce((s, c) => s + (c.pct ?? 0), 0);

// §3.7 (CAT-05): deleted or unknown category → "Uncategorised".
export function catLabel(catId: string, categories: Category[]): string {
  return categories.find((c) => c.id === catId && isLive(c))?.name ?? t('Uncategorised');
}

export type Result<R> = { ok: true; rec: R } | { ok: false; msg?: string };
export interface FixedForm { name: string; catId: string; amount: string | number; day: string | number; from: string; until: string; active: boolean }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// §3.2 (FRD §9.1). YYYY-MM strings compare correctly as strings; until = from is valid.
export function validateFixed(form: FixedForm, categories: Category[]): Result<Pick<Fixed, 'name' | 'catId' | 'amount' | 'day' | 'from' | 'until' | 'active'>> {
  const name = form.name.trim(), amount = Math.round(Number(form.amount));
  const day = clamp(Math.trunc(Number(form.day)) || 1, 1, 31);
  const from = isYm(form.from) ? form.from : '', until = form.until || null; // Firefox, desktop Safari: month is a text box
  if (!name || !(amount > 0) || !from) return { ok: false, msg: 'Fill in name, amount and start month' };
  if (until && !isYm(until)) return { ok: false }; // no agreed message: the view points at the box
  if (until && until < from) return { ok: false, msg: 'End month is before the start month' };
  const exp = categories.filter((c) => isLive(c) && c.kind === 'expense');
  const catId = exp.some((c) => c.id === form.catId) ? form.catId : exp[0]?.id ?? form.catId;
  return { ok: true, rec: { name, catId, amount, day, from, until, active: !!form.active } };
}

export interface CategoryForm { name: string; typeId: string; grp: string; pct: string | number; color: string }
export interface TypeForm { name: string; kind: string; color: string }

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const color = (c: string) => (COLOR.test(c) ? c : '#1240E0');
// Trimmed, case-insensitive name clash with a live record other than the one being edited.
const liveDup = (list: { id: string; name: string; deleted?: boolean }[], name: string, editId?: string) =>
  list.some((r) => isLive(r) && r.id !== editId && r.name.trim().toLowerCase() === name.toLowerCase());

// §3.3 (FRD §9.2, OP-M6-5). Empty name → not ok without a message (native "required").
export function validateCategory(form: CategoryForm, categories: Category[], types: TypeRec[], editId?: string):
  Result<Pick<Category, 'name' | 'typeId' | 'kind' | 'grp' | 'pct' | 'color'>> {
  const name = form.name.trim();
  if (!name) return { ok: false };
  if (liveDup(categories, name, editId)) return { ok: false, msg: 'That category already exists' };
  const live = types.filter(isLive), tp = live.find((x) => x.id === form.typeId) ?? live[0];
  const kind = tp?.kind ?? 'expense', f = flex(kind);
  const grp = f ? (['need', 'want', 'save'].includes(form.grp) ? form.grp : 'need') : null;
  const pct = f ? clamp(Math.round(Number(form.pct) || 0), 0, 100) : 0;
  return { ok: true, rec: { name, typeId: tp?.id ?? form.typeId, kind, grp, pct, color: color(form.color) } };
}

// §3.4 (FRD §9.3).
export function validateType(form: TypeForm, types: TypeRec[], editId?: string): Result<Pick<TypeRec, 'name' | 'kind' | 'color'>> {
  const name = form.name.trim();
  if (!name) return { ok: false };
  if (liveDup(types, name, editId)) return { ok: false, msg: 'That type already exists' };
  const kind = form.kind in BEHAV ? form.kind : 'expense';
  return { ok: true, rec: { name, kind, color: color(form.color) } };
}

// §3.6 (OP-M6-3): the view shows t(msg, vars).
export function canDeleteType(typeId: string, types: TypeRec[], categories: Category[]):
  { ok: true } | { ok: false; msg: string; vars?: Record<string, string | number> } {
  const live = types.filter(isLive);
  const n = categories.filter((c) => isLive(c) && c.typeId === typeId).length;
  if (n > 0) return { ok: false, msg: '“{name}” · categories: {n} · change their type first', vars: { name: types.find((x) => x.id === typeId)?.name ?? '', n } };
  if (live.length < 2) return { ok: false, msg: 'Keep at least one type' };
  return { ok: true };
}

// §3.8 (ADR-015 point 6): only changed records, as new objects; loan kinds get status 'open' (normaliseStatus).
export function cascadeType(type: TypeRec, categories: Category[], entries: Entry[]): { cats: Category[]; entries: Entry[] } {
  const mine = categories.filter((c) => isLive(c) && c.typeId === type.id), ids = new Set(mine.map((c) => c.id));
  const cats = mine.filter((c) => c.kind !== type.kind).map((c) => ({ ...c, kind: type.kind }));
  const es = entries.filter((e) => isLive(e) && e.kind !== type.kind && (e.typeId === type.id || ids.has(e.catId ?? '')))
    .map((e) => normaliseStatus({ ...e, kind: type.kind }));
  return { cats, entries: es };
}

// §3.9
export const cascadeCategory = (cat: Category, entries: Entry[]): Entry[] =>
  entries.filter((e) => isLive(e) && e.catId === cat.id && (e.typeId !== cat.typeId || e.kind !== cat.kind))
    .map((e) => normaliseStatus({ ...e, typeId: cat.typeId, kind: cat.kind }));

const pad2 = (n: number) => String(n).padStart(2, '0');
const FOODS = ['Groceries', 'Lunch with team', 'Dinner out', 'Vegetables & fruits', 'Snacks', 'Family dinner', 'Milk & bakery'];

// §3.10 (PRF-03): port of the mockup sampleFor() for one user, current and previous month of `today` (YYYY-MM-DD).
// The caller only adds these (new ids), never replaces. Categories that are not live are skipped.
export function buildSampleData(today: string, categories: Category[]): { entries: Entry[]; fixed: Fixed[] } {
  const live = new Map(categories.filter(isLive).map((c) => [c.id, c]));
  const y = +today.slice(0, 4), m = +today.slice(5, 7), cur = today.slice(0, 7);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad2(m - 1)}`;
  let s = 11; // mockup PRNG: same shape of data every time, new ids
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const R = (a: number, b: number) => Math.round((a + rnd() * (b - a)) / 10) * 10;
  const entries: Entry[] = [];
  const add = (date: string, catId: string, amount: number, note: string, extra: Partial<Entry> = {}) => {
    const c = live.get(catId);
    if (c) entries.push({ id: newEntryId(), date, typeId: c.typeId, kind: c.kind, catId, amount: Math.round(amount), note, fixedId: null, person: null,
      due: null, status: null, settledOn: null, updatedAt: 0, deviceId: '', deleted: false, ...extra });
  };
  for (const ym of [prev, cur]) {
    const last = ym === cur ? +today.slice(8) : daysInMonth(ym), d = (n: number) => `${ym}-${pad2(Math.min(n, last))}`;
    const day = () => d(1 + Math.floor(rnd() * last));
    add(d(1), 'c-salary', 65000, 'Monthly salary');
    for (const note of FOODS) add(day(), 'c-food', R(180, 1500), note);
    for (let i = 0; i < 3; i++) add(day(), 'c-petrol', R(800, 1900), i ? 'Fuel top-up' : 'Fuel – full tank');
    add(day(), 'c-shopping', R(600, 3200), 'Home items');
  }
  const due = new Date(y, m - 1, +today.slice(8) + 7);
  add(`${cur}-${pad2(Math.min(+today.slice(8), 1 + Math.floor(rnd() * +today.slice(8))))}`, 'c-hand-loan-given', 5000, 'Hand loan',
    { person: 'Arun K', due: `${due.getFullYear()}-${pad2(due.getMonth() + 1)}-${pad2(due.getDate())}`, status: 'open' });
  const fixed = ([['House rent', 'c-rent', 15000, 5], ['Car loan EMI', 'c-loan-emi', 9500, 7]] as const)
    .filter(([, catId]) => live.has(catId))
    .map(([name, catId, amount, day]): Fixed => ({ id: 'f-' + crypto.randomUUID(), name, catId, amount, day, from: prev, until: null, active: true,
      updatedAt: 0, deviceId: '', deleted: false }));
  return { entries, fixed };
}
