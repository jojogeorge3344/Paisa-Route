// M2 S4 maths (M2-LLD §3, ADR-009). Pure (L2): data in, data out; `today` is always passed in.
import type { Category, Entry, Fixed, Meta } from '../store/local.ts';
import { ALERT_PCT, TREND_MAX_DAYS } from '../config.ts';
import { budgetFor, daysInMonth, isLive, spentByCat, type Plan } from './budget.ts';
import { fixedEntryId, localToday, pad, postDate, upcomingFixed } from './fixed.ts';
import { catLabel } from './settings.ts';
import { loanState, newEntryId } from './entries.ts';

export { isLive, loanState };

export type Filter = { mode: 'month' | 'range' | 'year'; ym: string; from: string; to: string; year: string; cats: string[]; type: string };

// §3.2: '' counts as missing (a cleared input takes its default).
export function normFilter(f: Partial<Filter>, today: string, meta: Meta | null): Filter {
  const ym = today.slice(0, 7);
  let from = f.from || ym + '-01', to = f.to || today;
  if (from > to) [from, to] = [to, from];
  const live = (list: { id: string; deleted?: boolean }[] | undefined, id: string) => !!list?.some((r) => r.id === id && isLive(r));
  return {
    mode: f.mode ?? 'month', ym: f.ym || ym, from, to, year: f.year || today.slice(0, 4),
    cats: (f.cats ?? []).filter((id) => live(meta?.categories, id)),
    type: f.type && live(meta?.types, f.type) ? f.type : 'all',
  };
}

export function periodOf(f: Filter): [string, string] {
  if (f.mode === 'month') return [f.ym + '-01', `${f.ym}-${pad(daysInMonth(f.ym))}`];
  if (f.mode === 'year') return [f.year + '-01-01', f.year + '-12-31'];
  return [f.from, f.to];
}

export function yearsOf([from, to]: [string, string]): string[] {
  const out: string[] = [];
  for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) out.push(String(y));
  return out;
}

export function yearOptions(entries: Entry[], knownYears: number[], today: string): string[] {
  const ys = new Set([today.slice(0, 4), ...knownYears.map(String), ...entries.filter(isLive).map((e) => e.date.slice(0, 4))]);
  return [...ys].sort().reverse();
}

export function select(entries: Entry[], f: Filter): Entry[] {
  const [a, b] = periodOf(f);
  return entries.filter((e) => isLive(e) && e.date >= a && e.date <= b
    && (!f.cats.length || f.cats.includes(e.catId ?? '')) && (f.type === 'all' || e.typeId === f.type));
}

const sum = (es: Entry[]) => es.reduce((s, e) => s + e.amount, 0);
const ofKind = (es: Entry[], kind: string) => es.filter((e) => isLive(e) && e.kind === kind);

// §3.7: the −999 floor keeps the tile readable when income is tiny.
export function kpis(sel: Entry[]): { income: number; spent: number; saved: number; rate: number } {
  const income = sum(ofKind(sel, 'income')), spent = sum(ofKind(sel, 'expense')), saved = income - spent;
  return { income, spent, saved, rate: income > 0 ? Math.max(-999, Math.round((saved / income) * 100)) : 0 };
}

export type LoanRow = { id: string; person: string; amount: number; due: string | null; state: 'pending' | 'overdue' };
export type LoanSummary = { total: number; count: number; next: { due: string; overdue: boolean } | null; list: LoanRow[] };

// §3.9: all time, whatever the filters (FRD "not period-bound").
export function loans(entries: Entry[], kind: 'receivable' | 'payable', today: string): LoanSummary {
  const open = ofKind(entries, kind).filter((e) => e.status === 'open')
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.date.localeCompare(b.date));
  const list = open.map((e) => ({ id: e.id, person: e.person ?? '', amount: e.amount, due: e.due || null,
    state: loanState(e, today) as LoanRow['state'] }));
  const first = list[0]?.due;
  return { total: sum(open), count: open.length, next: first ? { due: first, overdue: first < today } : null, list };
}

export type CatRow = { catId: string | null; name: string; color: string; amount: number; pct: number };

// §3.10 (CAT-05): every missing or deleted category shares one "Uncategorised" row.
export function byCategory(sel: Entry[], categories: Category[]): CatRow[] {
  const live = new Map(categories.filter(isLive).map((c) => [c.id, c]));
  const spent = new Map<string | null, number>();
  for (const e of ofKind(sel, 'expense')) {
    const id = live.has(e.catId ?? '') ? e.catId! : null;
    spent.set(id, (spent.get(id) ?? 0) + e.amount);
  }
  const total = [...spent.values()].reduce((a, b) => a + b, 0);
  return [...spent].map(([catId, amount]) => ({ catId, name: catLabel(catId ?? '', categories), color: live.get(catId ?? '')?.color ?? '--mute',
    amount, pct: total ? Math.round((amount / total) * 100) : 0 })).sort((a, b) => b.amount - a.amount);
}

export type Series = { unit: 'day' | 'month'; labels: string[]; income: number[]; spent: number[]; saved: number[] };

// Local date fields only (D-20): toISOString() would shift the day.
const dayOf = (s: string, add = 0) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + add);

const addMonths = (ym: string, n: number): string => {
  const m = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n;
  return `${Math.floor(m / 12)}-${pad((m % 12) + 1)}`;
};

function keysOf([a, b]: [string, string], unit: Series['unit']): string[] {
  const out: string[] = [];
  if (unit === 'day') for (let d = a; d <= b; d = localToday(dayOf(d, 1))) out.push(d);
  else {
    // Counted, not compared as strings: "10000-01" sorts before "9999-12".
    const count = (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
    for (let i = 0; i <= count; i++) out.push(addMonths(a, i));
  }
  return out;
}

// §3.11: one pass over sel into keyed buckets.
export function trend(sel: Entry[], f: Filter): Series {
  const p = periodOf(f);
  const days = Math.round((dayOf(p[1]).getTime() - dayOf(p[0]).getTime()) / 86_400_000) + 1;
  const unit = f.mode === 'year' || days > TREND_MAX_DAYS ? 'month' : 'day';
  const labels = keysOf(p, unit);
  const at = new Map(labels.map((k, i) => [k, i]));
  const income = labels.map(() => 0), spent = labels.map(() => 0);
  for (const e of sel) {
    const i = at.get(unit === 'day' ? e.date : e.date.slice(0, 7));
    if (i === undefined) continue;
    if (e.kind === 'income') income[i] += e.amount;
    else if (e.kind === 'expense') spent[i] += e.amount;
  }
  return { unit, labels, income, spent, saved: income.map((v, i) => v - spent[i]) };
}

export type UsageRow = { catId: string; limit: number; spent: number; pct: number; over: boolean; near: boolean; fixed: boolean };
export type Usage = { sub: { salary: number; fixed: number; flexible: number }; rows: UsageRow[] };

// §3.12 (ADR-010): limits come from the unfiltered month; row spending honours the filters.
export function budgetUsage(meta: Meta, entries: Entry[], sel: Entry[], f: Filter): Usage | null {
  if (f.mode !== 'month') return null;
  const plan = budgetFor(meta, entries.filter((e) => isLive(e) && e.date.startsWith(f.ym)), f.ym);
  const expense = new Set(meta.categories.filter((c) => isLive(c) && c.kind === 'expense').map((c) => c.id));
  const spentOf = spentByCat(sel, f.ym);
  const rows = Object.entries(plan.limits).filter(([c]) => expense.has(c) && (!f.cats.length || f.cats.includes(c))).map(([catId, limit]) => {
    const spent = spentOf[catId] ?? 0;
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const over = spent > limit, fixed = plan.fixedByCat[catId] > 0;
    return { catId, limit, spent, pct, over, near: !over && !fixed && pct >= ALERT_PCT, fixed };
  });
  const rank = (r: UsageRow) => (r.over && !r.limit ? Infinity : r.pct);
  rows.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a)));
  return { sub: { salary: plan.salary, fixed: plan.fixedTotal, flexible: plan.flexible }, rows };
}

// §3.13 (D-21, ADR-012): existing() sees tombstones, so a cost the user deleted for this month is not promised again.
export function fixedComingUp(meta: Meta, entries: Entry[], today: string, existing: (id: string) => Entry | undefined = () => undefined):
  { fixed: Fixed; date: string }[] {
  const ym = today.slice(0, 7);
  return upcomingFixed(meta, entries.filter((e) => e.date.startsWith(ym)), ym, today, existing)
    .sort((a, b) => a.date.localeCompare(b.date) || a.fixed.name.localeCompare(b.fixed.name));
}

// §3.14: insights are t() keys plus pre-formatted vars, so this module stays free of translation and prefs.
export type Msg = { key: string; vars: Record<string, string> };
export type Insight = { kind: 'over' | 'top' | 'fixed' | 'savings' | 'near' | 'owes' | 'oneoff'; title: Msg; text: Msg };
export type Fmt = { money(n: number): string; ym(ym: string): string; day(d: string): string };
export type InsightCtx = { f: Filter; all: Entry[]; sel: Entry[]; cats: CatRow[]; usage: Usage | null; plan: Plan | null; categories: Category[]; fmt: Fmt };

const msg = (key: string, vars: Record<string, string | number> = {}): Msg =>
  ({ key, vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])) });

export function insights({ f, all, sel, cats, usage, plan, categories, fmt }: InsightCtx, today: string): Insight[] {
  const out: Insight[] = [];
  const add = (kind: Insight['kind'], title: Msg, text: Msg) => out.push({ kind, title, text });
  const cat = (id: string | null | undefined) => catLabel(id ?? '', categories);
  const rows = usage?.rows ?? [], now = today.slice(0, 7);

  for (const r of rows.filter((x) => x.over && !x.fixed).slice(0, 2)) add('over', msg('{cat}: over budget', { cat: cat(r.catId) }),
    msg('{extra} extra · {spent} / {limit}', { extra: fmt.money(r.spent - r.limit), spent: fmt.money(r.spent), limit: fmt.money(r.limit) }));
  if (cats[0]) add('top', msg('Top category: {cat}', { cat: cats[0].name }),
    msg('{amount} · {pct}% of spending', { amount: fmt.money(cats[0].amount), pct: cats[0].pct }));
  if (plan && plan.fixedTotal > 0 && plan.salary > 0) add('fixed',
    msg('Fixed costs: {pct}% of salary', { pct: Math.round((plan.fixedTotal / plan.salary) * 100) }),
    msg('{total} · {names}', { total: fmt.money(plan.fixedTotal), names: plan.fixed.map((x) => x.name).join(', ') }));

  // OP-M2-8: the last two completed months, unfiltered.
  const [a, b] = [addMonths(today, -1), addMonths(today, -2)].map((ym) => ({ ym, ...kpis(all.filter((e) => e.date.startsWith(ym))) }));
  if (a.income > 0 && b.income > 0) add('savings', msg(a.rate > b.rate ? 'Savings up' : a.rate < b.rate ? 'Savings down' : 'Savings steady'),
    msg('{m1}: {a}% · {m2}: {b}%', { m1: fmt.ym(a.ym), a: a.rate, m2: fmt.ym(b.ym), b: b.rate }));

  const daysLeft = daysInMonth(now) - +today.slice(8) + 1;
  for (const r of rows.filter((x) => x.near).slice(0, 2)) {
    const left = r.limit - r.spent;
    add('near', msg('{cat}: {pct}% used', { cat: cat(r.catId), pct: r.pct }), f.ym === now
      ? msg('{left} left · {perDay} a day · {days} days to go', { left: fmt.money(left), perDay: fmt.money(Math.floor(left / daysLeft)), days: daysLeft })
      : msg('{left} left', { left: fmt.money(left) }));
  }

  const soon = loans(all, 'receivable', today).list[0];
  if (soon?.due) add('owes', msg('{person} owes you {amount}', { person: soon.person, amount: fmt.money(soon.amount) }),
    msg(soon.state === 'overdue' ? 'Overdue · {date}' : 'Due · {date}', { date: fmt.day(soon.due) }));
  const big = ofKind(sel, 'expense').filter((e) => !e.fixedId).sort((x, y) => y.amount - x.amount)[0];
  if (big) add('oneoff', msg('Biggest one-off expense'),
    msg('{amount} · {cat} · {date}', { amount: fmt.money(big.amount), cat: cat(big.catId), date: fmt.day(big.date) }));

  return out.slice(0, 4);
}

// §3.15 (OP-M2-13): a year still only in Drive counts as data, so demo rows never land in a real account.
export const hasData = (entries: Entry[], knownYears: number[], loadedYears: number[]): boolean =>
  entries.some(isLive) || knownYears.some((y) => !loadedYears.includes(y));

function seeded(s = 11): () => number { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const FOODS = ['Groceries', 'Lunch with team', 'Dinner out', 'Vegetables & fruits', 'Snacks', 'Family dinner', 'Milk & bakery'];

// §3.16 (DP Q1): the mockup seed() for one user, 12 months ending at `today`; every date derives from `today`.
export function sampleData(today: string, meta: Meta, rnd: () => number = seeded()): { entries: Entry[]; fixed: Fixed[] } {
  const live = new Map(meta.categories.filter(isLive).map((c) => [c.id, c]));
  const R = (a: number, b: number) => Math.round((a + rnd() * (b - a)) / 10) * 10;
  const pick = (list: string[]) => list[Math.floor(rnd() * list.length)];
  const ymAt = (k: number) => addMonths(today, k);
  const on = (k: number, day: number) => `${ymAt(k)}-${pad(day)}`;
  const from = (days: number) => localToday(dayOf(today, days));
  const entries: Entry[] = [];
  const add = (date: string, catId: string, amount: number, note: string, extra: Partial<Entry> = {}) => {
    const c = live.get(catId);
    if (c) entries.push({ id: extra.id ?? newEntryId(), date, typeId: c.typeId, kind: c.kind, catId, amount: Math.round(amount), note,
      fixedId: null, person: null, due: null, status: null, settledOn: null, updatedAt: 0, deviceId: '', deleted: false, ...extra });
  };
  const loan = (date: string, catId: string, amount: number, note: string, person: string, due: string, settledOn: string | null = null) =>
    add(date, catId, amount, note, { person, due, status: settledOn ? 'settled' : 'open', settledOn });

  for (let k = -11; k <= 0; k++) {
    const last = k === 0 ? +today.slice(8) : daysInMonth(ymAt(k));
    const d = (n: number) => on(k, Math.min(n, last));
    const any = () => d(1 + Math.floor(rnd() * last));
    add(d(1), 'c-salary', k <= -8 ? 60000 : 65000, 'Monthly salary');
    for (const note of FOODS) add(any(), 'c-food', R(180, 1500), note);
    for (let i = 0; i < 3; i++) add(any(), 'c-petrol', R(800, 1900), i ? 'Fuel top-up' : 'Fuel – full tank');
    add(d(3 + Math.floor(rnd() * 8)), 'c-mobile-recharge', rnd() > 0.5 ? 599 : 299, 'Prepaid recharge');
    add(d(4 + Math.floor(rnd() * 10)), 'c-electricity', R(450, 1400), 'Electricity bill');
    add(any(), 'c-shopping', R(600, 3200), pick(['Winter jacket', 'Shoes', 'Home items', 'Gift']));
    if (rnd() > 0.6) add(any(), 'c-shopping', R(800, 5000), 'Online sale');
    add(any(), 'c-entertainment', R(300, 1200), pick(['Movie night', 'OTT subscription', 'Weekend outing']));
    if (rnd() > 0.65) add(any(), 'c-medical-misc', R(300, 2500), 'Pharmacy');
    if ((k + 12) % 3 === 0 || k === 0) add(d(10), 'c-car-service', R(3600, 4800), 'Periodic service + oil change');
    if (k === -2) add(d(18), 'c-bonus-extra-income', R(12000, 18000), 'Festival bonus');
    if (k === -6) add(d(22), 'c-bonus-extra-income', 8000, 'Freelance project');
    if (k < -1 && k > -10 && rnd() > 0.5)
      loan(d(12), 'c-hand-loan-given', R(2000, 5000), 'Hand loan', pick(['Rahul M', 'Arun K', 'Neha S']), d(28), d(26));
  }
  loan(on(-11, 10), 'c-borrowed', 50000, 'Loan for car down payment', 'Suresh K', on(-5, 10), from(-3));
  loan(on(-10, 6), 'c-hand-loan-given', 8000, 'Hand loan', 'Rahul M', on(-9, 6), on(-8, 2));
  loan(on(-9, 14), 'c-borrowed', 12000, 'Medical emergency', 'Anjali R', on(-7, 14), on(-6, 20));
  loan(on(-4, 9), 'c-hand-loan-given', 6000, 'Hand loan', 'Neha S', on(-3, 9));
  const open = (catId: string, person: string, amount: number, back: number, due: number, note: string) =>
    loan(from(-back), catId, amount, note, person, from(due));
  open('c-hand-loan-given', 'Arun K', 5000, 1, 2, 'Hand loan');
  open('c-hand-loan-given', 'Rahul M', 4500, 12, 7, 'Trip advance');
  open('c-hand-loan-given', 'Neha S', 3000, 20, 18, 'Concert tickets');
  open('c-borrowed', 'Vishnu P', 4000, 5, 5, 'Trip share');
  open('c-borrowed', 'Anjali R', 3200, 9, 15, 'Borrowed for bike repair');

  const fixed = ([['House rent', 'c-rent', 15000, 5, -11, null], ['Car loan EMI', 'c-loan-emi', 9500, 7, -10, ymAt(25)]] as const)
    .filter(([, catId]) => live.has(catId)).map(([name, catId, amount, day, start, until]): Fixed =>
      ({ id: 'f-' + crypto.randomUUID(), name, catId, amount, day, from: ymAt(start), until, active: true, updatedAt: 0, deviceId: '', deleted: false }));
  for (const f of fixed) for (let k = -11; k <= 0; k++) {
    const ym = ymAt(k), date = postDate(f, ym);
    if (ym >= f.from && date <= today) add(date, f.catId, f.amount, f.name, { id: fixedEntryId(f.id, ym), fixedId: f.id });
  }
  return { entries, fixed };
}
