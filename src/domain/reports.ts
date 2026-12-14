// M5 report model (M5-LLD §3). Pure (L2): data in, data out; `today` is always passed in.
import type { Category, Entry, Meta, TypeRec } from '../store/local.ts';
import { budgetFor, daysInMonth, isLive, type Plan } from './budget.ts';
import { loanState } from './entries.ts';
import { pad } from './fixed.ts';
import { LANGS, t as translate } from '../i18n/translate.ts';

export type ReportType = 'monthly' | 'weekly' | 'range' | 'multi' | 'yearly' | 'category' | 'loans';
export interface ReportParams {
  type: ReportType; ym: string; wk: string; from: string; to: string; fromYm: string; toYm: string; year: number; catId: string; tx: boolean;
}
export interface Period { from: string; to: string; months: string[]; allTime: boolean }

export const REPORT_TYPES: ReadonlyArray<readonly [ReportType, string]> = [['monthly', 'Monthly'], ['weekly', 'Week-wise'],
  ['range', 'Custom days'], ['multi', 'Multi-month comparison'], ['yearly', 'Yearly'], ['category', 'Category'], ['loans', 'Loans & dues']];

export interface ReportData { meta: Meta; entries: Entry[]; version: number; sub: string }
export interface Per {
  ym: string; salary: number; extra: number; income: number; spent: number; fixed: number; wants: number; saved: number; rate: number;
  byCat: Record<string, number>; top: [string, number] | null; rank: number | null;
}
export interface Model {
  params: ReportParams; period: Period; title: string; sub: string; today: string; categories: Category[]; types: TypeRec[];
  list: Entry[]; exp: Entry[]; income: number; spent: number; fixedSp: number; needs: number; wants: number; saved: number; rate: number;
  avgDay: number; cats: [string, number][]; per: Per[]; rank: Per[]; multiMonth: boolean; daily: boolean; dow: number[]; top5: Entry[];
  loans: Entry[]; loan: { lent: number; got: number; toGet: number; borrowed: number; repaid: number; toPay: number };
  salChanges: { ym: string; from: number; to: number }[]; budget: Plan | null;
}

// How a caller writes app strings, months and dates: English here; screen, Excel and German PDF pass their own.
export interface Fmt { t: (s: string) => string; ym: (ym: string) => string; date: (d: string) => string; dow: (d: number) => string }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const EN: Fmt = {
  t: (s) => s,
  ym: (ym) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`,
  date: (d) => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`,
  dow: (d) => DOW[d],
};

// Day arithmetic on UTC so no time zone or DST shift can move a date.
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const DAY = 864e5;
const monthStart = (ym: string) => ym + '-01';
const monthEnd = (ym: string) => `${ym}-${daysInMonth(ym)}`;
const sorted = (a: string, b: string): [string, string] => (a <= b ? [a, b] : [b, a]);

// The latest 240, so recent data is never cut; counted in numbers, as year 10000 sorts before 9999 as text.
function monthsOf(from: string, to: string): string[] {
  const index = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1;
  const end = index(to), start = Math.max(index(from), end - 239);
  return Array.from({ length: end - start + 1 }, (_, i) => `${Math.floor((start + i) / 12)}-${pad(((start + i) % 12) + 1)}`);
}

// Month, date and weekday names in one language (D-44); English needs no Intl.
export function fmtFor(lang: string): Fmt {
  if (lang === 'en') return EN;
  const locale = LANGS.find((l) => l[0] === lang)?.[3] ?? 'en-IN';
  const by = (o: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' });
    return (d: string) => f.format(utc(d));
  };
  const month = by({ month: 'short', year: 'numeric' }), day = by({ day: 'numeric', month: 'short', year: 'numeric' }), week = by({ weekday: 'long' });
  return { t: (s) => translate(s, {}, lang), ym: (ym) => month(ym + '-01'), date: day, dow: (d) => week(iso(Date.UTC(2024, 0, 1 + d))) }; // 2024-01-01 is a Monday
}

// LLD §3.2 (FRD §8.1).
export function periodFor(params: ReportParams, today: string): Period {
  const { type } = params;
  if (type === 'loans') return { from: '0000-01-01', to: '9999-12-31', months: [], allTime: true };
  let from: string, to: string;
  if (type === 'monthly') [from, to] = [monthStart(params.ym), monthEnd(params.ym)];
  else if (type === 'weekly') {
    const day = utc(params.wk || today), mon = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
    [from, to] = [iso(mon), iso(mon + 6 * DAY)];
  } else if (type === 'multi') {
    const [a, b] = sorted(params.fromYm, params.toYm);
    [from, to] = [monthStart(a), monthEnd(b)];
  } else if (type === 'yearly') [from, to] = [`${params.year}-01-01`, `${params.year}-12-31`];
  else [from, to] = sorted(params.from, params.to);
  return { from, to, months: monthsOf(from, to), allTime: false };
}

// LLD §3.3.
export function yearsFor(period: Period, knownYears: number[]): number[] {
  if (period.allTime) return knownYears;
  const first = +period.from.slice(0, 4), last = +period.to.slice(0, 4);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

const sum = (es: Entry[]) => es.reduce((n, e) => n + e.amount, 0);
const rateOf = (saved: number, income: number) => (income > 0 ? Math.round((saved / income) * 100) : 0);
const daysFrom = (a: string, b: string) => (utc(b) - utc(a)) / DAY + 1; // inclusive
function totalsBy(es: Entry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of es) out[e.catId ?? ''] = (out[e.catId ?? ''] ?? 0) + e.amount;
  return out;
}
const descending = (by: Record<string, number>): [string, number][] => Object.entries(by).sort((a, b) => b[1] - a[1]);
const weekday = (d: string) => (new Date(utc(d)).getUTCDay() + 6) % 7; // 0 = Monday

// LLD §3.7: Pending / Overdue / Settled are display states of the stored open | settled.
export function loanStatus(e: Entry, today: string, fmt: Fmt = EN): string {
  const state = loanState(e, today);
  if (state === 'settled') return e.settledOn ? `${fmt.t('Settled on')} ${fmt.date(e.settledOn)}` : fmt.t('Settled');
  const label = fmt.t(state === 'overdue' ? 'Overdue' : 'Pending');
  return e.due ? `${label} · ${fmt.t('due')} ${fmt.date(e.due)}` : label;
}

// No live record: shown as "Uncategorised", in grey (FRD §11.2).
export const isGone = (list: { id: string; deleted?: boolean }[], id: string | null | undefined) => !list.some((r) => r.id === id && isLive(r));

// A name comes only from a live record.
export const liveName = (list: { id: string; name: string; deleted?: boolean }[], id: string | null | undefined, fmt: Pick<Fmt, 't'> = EN) =>
  list.find((r) => r.id === id && isLive(r))?.name ?? fmt.t('Uncategorised');

const TITLES: Record<ReportType, string> = { monthly: 'Monthly report', weekly: 'Weekly report', range: 'Custom days report',
  multi: 'Multi-month comparison', yearly: 'Yearly report', category: 'Category report', loans: 'Loans & dues report' };

export function titleOf(model: Pick<Model, 'params' | 'categories'>, fmt: Fmt = EN): string {
  const { type, catId } = model.params, title = fmt.t(TITLES[type]);
  return type === 'category' && catId !== 'all' ? `${title} · ${liveName(model.categories, catId, fmt)}` : title;
}

export function subOf(model: Pick<Model, 'params' | 'period'>, fmt: Fmt = EN): string {
  const { params: { type, ym, year }, period } = model;
  if (type === 'monthly') return fmt.ym(ym);
  if (type === 'yearly') return String(year);
  if (type === 'loans') return fmt.t('All time');
  return `${fmt.date(period.from)} – ${fmt.date(period.to)}`;
}

// LLD §3.4 (DP R5): the last 8 models. A write bumps the version; sign-out does not, so the account is in the key.
const cache = new Map<string, Model>();

// `data.entries` are the live records of the period; the store is never read here.
export function buildReport(params: ReportParams, data: ReportData, today: string): Model {
  const key = `${JSON.stringify(params)}|${today}|${data.version}|${data.sub}`;
  let model = cache.get(key);
  if (!model) {
    cache.set(key, (model = compute(params, data, today)));
    if (cache.size > 8) cache.delete(cache.keys().next().value!);
  }
  return model;
}

function compute(params: ReportParams, data: ReportData, today: string): Model {
  const period = periodFor(params, today), { type, catId } = params, loansType = type === 'loans';
  const categories = data.meta.categories, types = data.meta.types;
  const inScope = data.entries.filter((e) => period.allTime || (e.date >= period.from && e.date <= period.to))
    .sort((a, b) => a.date.localeCompare(b.date));
  let list = inScope.filter((e) => e.kind === 'income' || e.kind === 'expense' || e.kind === 'saving');
  if (catId !== 'all' && type !== 'multi' && !loansType) list = list.filter((e) => e.catId === catId || e.kind === 'income');
  const exp = list.filter((e) => e.kind === 'expense');
  const grp = new Map(categories.filter(isLive).map((c) => [c.id, c.grp]));
  const wantsOf = (es: Entry[]) => sum(es.filter((e) => grp.get(e.catId ?? '') === 'want'));
  const income = sum(list.filter((e) => e.kind === 'income')), spent = sum(exp), fixedSp = sum(exp.filter((e) => e.fixedId));
  const wants = wantsOf(exp), saved = income - spent;
  const span = loansType ? 0 : daysFrom(period.from, period.to);
  // Future days do not dilute the average.
  const effDays = loansType ? 1 : Math.max(1, daysFrom(period.from, period.to < today ? period.to : today));

  const per: Per[] = period.months.map((ym) => {
    const month = list.filter((e) => e.date.startsWith(ym)), out = month.filter((e) => e.kind === 'expense');
    const inc = month.filter((e) => e.kind === 'income'), mIncome = sum(inc), mSpent = sum(out), byCat = totalsBy(out);
    const salary = sum(inc.filter((e) => e.catId === 'c-salary'));
    return { ym, salary, extra: mIncome - salary, income: mIncome, spent: mSpent, fixed: sum(out.filter((e) => e.fixedId)),
      wants: wantsOf(out), saved: mIncome - mSpent, rate: rateOf(mIncome - mSpent, mIncome), byCat, top: descending(byCat)[0] ?? null, rank: null };
  });
  const rank = per.filter((m) => m.spent > 0).sort((a, b) => b.spent - a.spent);
  rank.forEach((m, i) => (m.rank = i + 1));
  let lastSalary = 0; // a month without salary is skipped, not treated as a change
  const salChanges = per.flatMap((m) => {
    const prev = lastSalary;
    lastSalary = m.salary || prev;
    return prev && m.salary && m.salary !== prev ? [{ ym: m.ym, from: prev, to: m.salary }] : [];
  });

  const oneOff = exp.filter((e) => !e.fixedId);
  const dow = [0, 0, 0, 0, 0, 0, 0];
  for (const e of oneOff) dow[weekday(e.date)] += e.amount;

  const loans = inScope.filter((e) => e.kind === 'receivable' || e.kind === 'payable');
  const of = (kind: string, settled?: boolean) =>
    sum(loans.filter((e) => e.kind === kind && (settled === undefined || (e.status === 'settled') === settled)));
  const loan = { lent: of('receivable'), got: of('receivable', true), toGet: of('receivable', false),
    borrowed: of('payable'), repaid: of('payable', true), toPay: of('payable', false) };

  // The budget compares the whole month, so it ignores the category filter; no saved plan → no budget view.
  const plan = type === 'monthly' ? budgetFor(data.meta, inScope, params.ym) : null;

  return {
    title: titleOf({ params, categories }), sub: subOf({ params, period }),
    params, period, today, categories, types, list, exp, income, spent, fixedSp, wants, needs: spent - wants - fixedSp,
    saved, rate: rateOf(saved, income), avgDay: loansType ? 0 : spent / effDays, cats: descending(totalsBy(exp)),
    per, rank, multiMonth: per.length > 1, daily: !loansType && span <= 62, dow,
    top5: [...oneOff].sort((a, b) => b.amount - a.amount).slice(0, 5), loans, loan, salChanges, budget: plan?.saved ? plan : null,
  };
}

type HighlightFmt = Pick<Fmt, 't' | 'ym' | 'dow'>;
// LLD §3.5. Sentences are assembled from existing dictionary rows.
export function highlights(model: Model, fmtMoney: (n: number) => string, fmt: HighlightFmt = EN): [string, string][] {
  const { t } = fmt, f = fmtMoney, { loan, per, rank, spent, cats, dow } = model;
  const out: [string, string][] = [];
  const add = (label: string, value: string) => out.push([t(label), value]);
  if (model.params.type === 'loans') {
    add('Still to receive', f(loan.toGet));
    add('Still to pay', f(loan.toPay));
    add('Net position', f(loan.toGet - loan.toPay));
    add('Paid back so far', f(loan.repaid));
    add('Received back so far', f(loan.got));
    const late = model.loans.filter((e) => loanState(e, model.today) === 'overdue');
    add('Overdue', late.length ? `${late.length} · ${f(sum(late))}` : t('None'));
    return out;
  }
  const share = (v: number) => (spent ? Math.round((v / spent) * 100) : 0);
  const ofSpending = (v: number) => `${f(v)} · ${share(v)}% ${t('of spending')}`;
  if (model.multiMonth && rank.length) {
    add('Highest spending month', `${fmt.ym(rank[0].ym)} · ${f(rank[0].spent)}`);
    const low = rank[rank.length - 1];
    if (rank.length > 1) add('Lowest spending month', `${fmt.ym(low.ym)} · ${f(low.spent)}`);
  }
  if (cats[0]) add('Top category', `${liveName(model.categories, cats[0][0], fmt)} · ${f(cats[0][1])} (${share(cats[0][1])}%)`);
  const most = Math.max(...dow);
  if (most > 0) add('Heaviest spending day', `${fmt.dow(dow.indexOf(most))} · ${f(most)} ${t('(excl. fixed)')}`);
  if (model.multiMonth) {
    add('Salary', model.salChanges.length
      ? model.salChanges.map((c) => `${c.to > c.from ? '+' : '−'}${f(Math.abs(c.to - c.from))} · ${fmt.ym(c.ym)} (${f(c.from)} → ${f(c.to)})`).join('; ')
      : `${t('No change')} · ${f(per.find((m) => m.salary)?.salary ?? 0)} ${t('a month')}`);
  }
  const extra = per.reduce((n, m) => n + m.extra, 0);
  add('Extra income', extra ? `${f(extra)} ${t('on top of salary')}` : t('None'));
  add('Fixed costs', ofSpending(model.fixedSp));
  add('Unwanted spends', ofSpending(model.wants));
  add('You should have saved', `${f(model.saved)} · ${model.rate}% ${t('of income')}`);
  if (loan.toGet || loan.toPay) add('After open loans settle', f(model.saved + loan.toGet - loan.toPay));
  return out;
}

export type ChartId = 'pTrend' | 'pCat' | 'pMix' | 'pRank' | 'pStack' | 'pDow' | 'pBud' | 'pLoan';
// `list` leaves loans out of the totals, but a period with only a loan is not empty.
export const isEmpty = (m: Pick<Model, 'list' | 'loans'>) => !m.list.length && !m.loans.length;

// LLD §3.6: [id, title, wide]. No entries or loans → no charts (FRD §8.1); Loans & dues always has its one.
export function chartSpecs(model: Model): [ChartId, string, boolean][] {
  if (model.params.type === 'loans') return [['pLoan', 'Loans: settled vs pending', true]];
  if (isEmpty(model)) return [];
  const out: [ChartId, string, boolean][] = [
    ['pTrend', model.daily ? 'Daily spending & running total' : 'Income, spending and savings by month', true],
    ['pCat', 'Spending by category', false], ['pMix', 'Fixed, needs and wants', false]];
  if (model.multiMonth) out.push(['pRank', 'Months ranked by spending', false], ['pStack', 'Where the money went each month', false]);
  out.push(['pDow', 'Spending by weekday (excl. fixed)', false]);
  if (model.budget) out.push(['pBud', 'Budget vs actual', true]);
  if (model.loans.length) out.push(['pLoan', 'Loans in this period', false]);
  return out;
}

// LLD §3.8 (REP-06): always from the English title and period, so it never strips to nothing.
export function fileName(model: Pick<Model, 'title' | 'sub'>, ext: 'pdf' | 'xlsx'): string {
  const base = `PaisaFlow ${model.title} ${model.sub}`.replace(/[–—]/g, '-').replace(/[^A-Za-z0-9 -]+/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 90).trim();
  return `${base}.${ext}`;
}
