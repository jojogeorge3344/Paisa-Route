// M2 S4 maths (M2-LLD §3, Test-Spec TC-M2-001…031). today = 2026-12-13.
import { describe, it, expect, vi } from 'vitest';
import type { Entry, Meta } from '../store/local.ts';
import { seedMeta } from './settings.ts';
import { normFilter, periodOf, yearsOf, yearOptions, select, kpis, loans, loanState, byCategory, trend, budgetUsage, fixedComingUp, insights, type Msg, hasData, sampleData } from './dashboard.ts';
import { fixedFor } from './budget.ts';
import { budgetFor } from './budget.ts';

const TODAY = '2026-12-13';
const meta: Meta = { ...seedMeta(), fixed: [], budgets: [] };
let seq = 0;
const E = (date: string, kind: string, amount: number, catId: string | null = 'c-food', extra: Partial<Entry> = {}): Entry => ({
  id: 'e-' + ++seq, date, kind, amount, catId, typeId: meta.categories.find((c) => c.id === catId)?.typeId ?? 't-exp',
  updatedAt: 1, deviceId: 'd', deleted: false, ...extra,
});
const F = (patch: object = {}) => normFilter(patch, TODAY, meta);

describe('filters', () => {
  it('TC-M2-001 TC-M2-P01 TC-M2-N01 defaults and reversed range swapped', () => {
    expect(F()).toEqual({ mode: 'month', ym: '2026-12', from: '2026-12-01', to: TODAY, year: '2026', cats: [], type: 'all' });
    expect(F({ mode: 'range', from: '2026-12-20', to: '2026-12-05' })).toMatchObject({ from: '2026-12-05', to: '2026-12-20' });
    expect(F({ ym: '', from: '', to: '', year: '' })).toEqual(F());
  });
  it('TC-M2-002 periodOf', () => {
    expect(periodOf(F({ ym: '2026-02' }))).toEqual(['2026-02-01', '2026-02-28']);
    expect(periodOf(F({ ym: '2028-02' }))).toEqual(['2028-02-01', '2028-02-29']);
    expect(periodOf(F({ mode: 'year' }))).toEqual(['2026-01-01', '2026-12-31']);
    expect(yearsOf(['2025-12-20', '2026-01-10'])).toEqual(['2025', '2026']);
  });
  it('TC-M2-003 TC-M2-P04 year options', () => {
    const es = [E('2024-05-01', 'expense', 1), E('2026-05-01', 'expense', 1), E('2022-05-01', 'expense', 1, 'c-food', { deleted: true })];
    expect(yearOptions(es, [2025], TODAY)).toEqual(['2026', '2025', '2024']);
    expect(yearOptions([], [], TODAY)).toEqual(['2026']);
  });
  it('TC-M2-004 TC-M2-P03 category chips', () => {
    const es = [E(TODAY, 'expense', 1), E(TODAY, 'expense', 2, 'c-petrol'), E(TODAY, 'expense', 3, 'c-shopping')];
    expect(select(es, F())).toHaveLength(3);
    expect(select(es, F({ cats: ['c-food', 'c-petrol'] })).map((e) => e.amount)).toEqual([1, 2]);
  });
  it('TC-M2-005 type', () => {
    const es = [E(TODAY, 'expense', 1), E(TODAY, 'income', 2, 'c-salary')];
    expect(select(es, F({ type: 't-exp' })).map((e) => e.amount)).toEqual([1]);
    expect(select(es, F({ type: 'all' }))).toHaveLength(2);
  });
  it('TC-M2-006 deleted category and type drop out', () => {
    const m: Meta = { ...meta, categories: meta.categories.map((c) => (c.id === 'c-food' ? { ...c, deleted: true } : c)),
      types: meta.types.map((x) => (x.id === 't-sav' ? { ...x, deleted: true } : x)) };
    expect(normFilter({ cats: ['c-food', 'c-rent'], type: 't-sav' }, TODAY, m)).toMatchObject({ cats: ['c-rent'], type: 'all' });
  });
  it('TC-M2-007 month boundaries, tombstones excluded', () => {
    const es = ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01'].map((d) => E(d, 'expense', 1));
    es.push(E('2026-12-10', 'expense', 1, 'c-food', { deleted: true }));
    expect(select(es, F()).map((e) => e.date)).toEqual(['2026-12-01', '2026-12-31']);
  });
});

describe('kpis', () => {
  const inc = (n: number) => E(TODAY, 'income', n, 'c-salary'), exp = (n: number) => E(TODAY, 'expense', n);
  it('TC-M2-008 TC-M2-P06 worked example', () =>
    expect(kpis([inc(50000), exp(7000), exp(2000), E(TODAY, 'expense', 15000, 'c-rent', { fixedId: 'f-1' })]))
      .toEqual({ income: 50000, spent: 24000, saved: 26000, rate: 52 }));
  it('TC-M2-009 TC-M2-N03 no income', () => expect(kpis([exp(3000)])).toEqual({ income: 0, spent: 3000, saved: -3000, rate: 0 }));
  it('TC-M2-010 negative rate with a −999 floor', () => {
    expect(kpis([inc(1000), exp(4000)]).rate).toBe(-300);
    expect(kpis([inc(10), exp(5000)]).rate).toBe(-999);
  });
  it('TC-M2-011 TC-M2-N04 loans and savings are not counted; empty is all zeros', () => {
    const zero = { income: 0, spent: 0, saved: 0, rate: 0 };
    expect(kpis(['receivable', 'payable', 'saving'].map((k) => E(TODAY, k, 500)))).toEqual(zero);
    expect(kpis([])).toEqual(zero);
  });
});

const loan = (date: string, amount: number, due: string | null, extra: Partial<Entry> = {}) =>
  E(date, 'receivable', amount, 'c-hand-loan-given', { due, status: 'open', person: 'P' + amount, ...extra });

describe('loans', () => {
  it('TC-M2-012 loan states', () => {
    const es = [loan(TODAY, 1, TODAY), loan(TODAY, 2, '2026-12-12'), loan(TODAY, 3, null), loan(TODAY, 4, null, { status: 'settled' })];
    expect(es.map((e) => loanState(e, TODAY))).toEqual(['pending', 'overdue', 'pending', 'settled']);
  });
  it('TC-M2-013 TC-M2-P07 all-time open loans ordered by due, then date', () => {
    const es = [loan('2026-01-01', 2000, null), loan('2025-03-01', 5000, '2026-12-15'), loan('2025-04-01', 3000, '2026-12-10'),
      loan('2026-02-01', 9000, '2026-01-01', { status: 'settled' }), loan('2026-02-01', 1, null, { deleted: true })];
    const r = loans(es, 'receivable', TODAY);
    expect([r.total, r.count, r.next]).toEqual([10000, 3, { due: '2026-12-10', overdue: true }]);
    expect(r.list.map((x) => [x.due, x.state])).toEqual([['2026-12-10', 'overdue'], ['2026-12-15', 'pending'], [null, 'pending']]);
    expect(loans([loan('2026-05-01', 1, null), loan('2026-04-01', 2, null)], 'receivable', TODAY).list.map((x) => x.amount)).toEqual([2, 1]);
  });
  it('OP-M4-1 a stray status that is not settled is still open', () =>
    expect(loans([loan(TODAY, 1, null, { status: 'pending' }), loan(TODAY, 2, null, { status: null })], 'receivable', TODAY).total).toBe(3));
  it('TC-M2-014 nothing to pay', () => expect(loans([loan(TODAY, 1, null)], 'payable', TODAY)).toEqual({ total: 0, count: 0, next: null, list: [] }));
});

describe('category rows and trend', () => {
  it('TC-M2-015 TC-M2-P08 shares sorted by amount', () => {
    const rows = byCategory([E(TODAY, 'expense', 2000, 'c-petrol'), E(TODAY, 'expense', 15000, 'c-rent'), E(TODAY, 'expense', 7000),
      E(TODAY, 'income', 1, 'c-salary')], meta.categories);
    expect(rows.map((r) => [r.name, r.pct])).toEqual([['Rent', 63], ['Food', 29], ['Petrol', 8]]);
    expect(rows[0]).toMatchObject({ catId: 'c-rent', color: '#3B5BDB', amount: 15000 });
  });
  it('TC-M2-016 TC-M2-N05 deleted categories form one row', () => {
    const cats = meta.categories.map((c) => (c.id === 'c-food' ? { ...c, deleted: true } : c));
    expect(byCategory([E(TODAY, 'expense', 100), E(TODAY, 'expense', 50, 'c-gone')], cats))
      .toEqual([{ catId: null, name: 'Uncategorised', color: '--mute', amount: 150, pct: 100 }]);
    expect(byCategory([], cats)).toEqual([]);
  });
  it('TC-M2-017 day by day', () => {
    const s = trend([E('2026-12-01', 'income', 50000, 'c-salary'), E('2026-12-05', 'expense', 2000)], F());
    expect([s.unit, s.labels.length, s.income[0], s.spent[4], s.saved[4]]).toEqual(['day', 31, 50000, 2000, -2000]);
  });
  it('TC-M2-018 month by month, long ranges and New Year', () => {
    const y = trend([], F({ mode: 'year' }));
    expect([y.unit, y.labels[0], y.labels[11], y.labels.length]).toEqual(['month', '2026-01', '2026-12', 12]);
    const r = trend([E('2025-03-05', 'income', 10, 'c-salary'), E('2025-03-06', 'expense', 4)], F({ mode: 'range', from: '2025-01-01', to: TODAY }));
    expect([r.unit, r.labels.length]).toEqual(['month', 24]);
    expect(r.saved).toEqual(r.income.map((v, i) => v - r.spent[i]));
    expect(r.saved[2]).toBe(6);
    expect(trend([], F({ mode: 'range', from: '2025-12-30', to: '2026-01-02' })).labels)
      .toEqual(['2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02']);
  });
});

const fx = (id: string, day: number, extra: object = {}) => ({ id, name: id, catId: 'c-rent', amount: 15000, day, from: '2026-01', until: null,
  active: true, updatedAt: 1, deviceId: 'd', deleted: false, ...extra });
const plan = (salary: number, ym = '2026-12') => ({ id: 'b-' + ym, ym, salary, w: { 'c-food': 18, 'c-petrol': 0, 'c-car-service': 0,
  'c-mobile-recharge': 0, 'c-electricity': 0, 'c-shopping': 0, 'c-entertainment': 0, 'c-medical-misc': 0, 'c-emergency-fund': 0, 'c-sip': 0 },
  updatedAt: 1, deviceId: 'd', deleted: false });
const budgetMeta = (salary = 50000): Meta => ({ ...meta, budgets: [plan(salary)], fixed: [fx('f-1', 5)] });
const usageOf = (es: Entry[], m = budgetMeta(), patch: object = {}) => {
  const f = normFilter(patch, TODAY, m);
  return budgetUsage(m, es, select(es, f), f);
};

describe('budget used', () => {
  const rent = () => E('2026-12-05', 'expense', 15000, 'c-rent', { fixedId: 'f-1' });
  it('TC-M2-019 TC-M2-P09 over and fixed rows', () => {
    const u = usageOf([E(TODAY, 'expense', 7000), rent()])!;
    expect(u.rows[0]).toEqual({ catId: 'c-food', limit: 6300, spent: 7000, pct: 111, over: true, near: false, fixed: false });
    expect(u.rows[1]).toEqual({ catId: 'c-rent', limit: 15000, spent: 15000, pct: 100, over: false, near: false, fixed: true });
    expect(u.sub).toEqual({ salary: 50000, fixed: 15000, flexible: 35000 });
  });
  it('TC-M2-020 near the limit', () => expect(usageOf([E(TODAY, 'expense', 5100)])!.rows.find((r) => r.catId === 'c-food'))
    .toMatchObject({ pct: 81, near: true, over: false }));
  it('TC-M2-021 TC-M2-N06 Year and Date range give no rows', () => {
    expect(usageOf([], budgetMeta(), { mode: 'year' })).toBeNull();
    expect(usageOf([], budgetMeta(), { mode: 'range' })).toBeNull();
  });
  it('TC-M2-022 category and type filters apply to spending only', () => {
    const u = usageOf([E(TODAY, 'expense', 7000)], budgetMeta(), { cats: ['c-food'] })!;
    expect([u.rows.map((r) => r.catId), u.sub.salary]).toEqual([['c-food'], 50000]);
    const typed = usageOf([E(TODAY, 'expense', 7000)], budgetMeta(), { type: 't-inc' })!.rows.find((r) => r.catId === 'c-food');
    expect(typed).toMatchObject({ spent: 0, limit: 6300 });
  });
  it('TC-M2-023 salary 0 gives limit 0, over, sorted first', () => {
    expect(usageOf([E(TODAY, 'expense', 500)], { ...budgetMeta(0), fixed: [] })!.rows[0]).toMatchObject({ catId: 'c-food', limit: 0, pct: 0, over: true });
    // flexible 0: Food has limit 0; Rent (fixed) is at 111% and must come after it
    const u = usageOf([E(TODAY, 'expense', 500), E(TODAY, 'expense', 16650, 'c-rent')], budgetMeta(15000))!;
    expect(u.rows.slice(0, 2).map((r) => [r.catId, r.pct])).toEqual([['c-food', 0], ['c-rent', 111]]);
  });
});

describe('fixed, coming up', () => {
  const m: Meta = { ...meta, fixed: [fx('f-1', 5), fx('f-2', 20), fx('f-3', 8, { active: false }), fx('f-4', 9, { until: '2026-11' })] };
  const ids = (x: ReturnType<typeof fixedComingUp>) => x.map((r) => r.fixed.id);
  const posted = E('2026-12-05', 'expense', 15000, 'c-rent', { id: 'e-fix-f-1-2026-12', fixedId: 'f-1' });
  it('TC-M2-024 TC-M2-P10 only the unposted active cost of this month', () => expect(ids(fixedComingUp(m, [posted], TODAY))).toEqual(['f-2']));
  it('TC-M2-024 a deleted auto-post is not listed; last month only is listed', () => {
    const gone = { ...posted, deleted: true };
    expect(ids(fixedComingUp(m, [], TODAY, (id) => (id === gone.id ? gone : undefined)))).toEqual(['f-2']);
    const last = { ...posted, id: 'e-fix-f-1-2026-11', date: '2026-11-05' };
    expect(ids(fixedComingUp(m, [last], TODAY))).toEqual(['f-1', 'f-2']);
  });
  it('TC-M2-024 day 31 in February is dated the 28th, then by name', () => {
    const r = fixedComingUp({ ...meta, fixed: [fx('z', 31), fx('a', 28)] }, [], '2027-02-10');
    expect(r.map((x) => [x.fixed.id, x.date])).toEqual([['a', '2027-02-28'], ['z', '2027-02-28']]);
  });
});

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmt = { money: (n: number) => '₹' + n.toLocaleString('en-IN'), ym: (ym: string) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`,
  day: (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)}` };
const fill = (m: Msg) => m.key.replace(/\{(\w+)\}/g, (_, k) => m.vars[k]);
function run(all: Entry[], m: Meta = meta, patch: object = {}, today = TODAY) {
  const f = normFilter(patch, today, m), sel = select(all, f);
  const out = insights({ f, all, sel, cats: byCategory(sel, m.categories), usage: budgetUsage(m, all, sel, f),
    plan: f.mode === 'month' ? budgetFor(m, all, f.ym) : null, categories: m.categories, fmt }, today);
  return { kinds: out.map((i) => i.kind), lines: out.map((i) => [fill(i.title), fill(i.text)]) };
}
const saving = (ym: string, spent: number) => [E(ym + '-01', 'income', 1000, 'c-salary'), E(ym + '-02', 'expense', spent)];

describe('insights', () => {
  const over: Meta = { ...meta, fixed: [fx('House rent', 5)], budgets: [{ ...plan(50000), w: { ...plan(50000).w, 'c-petrol': 9, 'c-shopping': 10 } }] };
  const spent = () => [E(TODAY, 'expense', 7000), E(TODAY, 'expense', 3300, 'c-petrol'), E(TODAY, 'expense', 5000, 'c-shopping'),
    E('2026-12-05', 'expense', 15000, 'c-rent', { fixedId: 'f-1' })];
  it('TC-M2-025 TC-M2-P11 at most 4, in order, highest pct first', () => {
    const r = run([...spent(), loan(TODAY, 3000, '2026-12-10'), ...saving('2026-10', 800), ...saving('2026-11', 700)], over);
    expect(r.kinds).toEqual(['over', 'over', 'top', 'fixed']);
    expect(r.lines.slice(0, 2).map((l) => l[0])).toEqual(['Shopping: over budget', 'Food: over budget']); // 143%, 111%
  });
  it('TC-M2-026 over budget, top category and fixed costs texts', () => {
    const r = run([E(TODAY, 'expense', 7000), E('2026-12-05', 'expense', 15000, 'c-rent', { fixedId: 'f-1' }), E(TODAY, 'expense', 2000, 'c-petrol', { date: '2026-12-02' })],
      { ...budgetMeta(), fixed: [fx('House rent', 5)] });
    expect(r.lines).toEqual(expect.arrayContaining([['Food: over budget', '₹700 extra · ₹7,000 / ₹6,300'],
      ['Top category: Rent', '₹15,000 · 63% of spending'], ['Fixed costs: 30% of salary', '₹15,000 · House rent']]));
  });
  it('TC-M2-027 savings up, down and steady over the last two completed months', () => {
    const at = (nov: number, patch: object = {}) => run([...saving('2026-10', 800), ...saving('2026-11', nov)], meta, patch).lines;
    expect(at(750)).toContainEqual(['Savings up', 'November 2026: 25% · October 2026: 20%']);
    expect(at(850, { cats: ['c-petrol'] })[0][0]).toBe('Savings down'); // filters do not apply (OP-M2-8)
    expect(at(800)[0][0]).toBe('Savings steady');
    expect(run([...saving('2026-11', 1), ...saving('2026-12', 1)], meta, { ym: '2027-01' }, '2027-01-05').lines[0][1])
      .toMatch(/^December 2026: .* · November 2026: /);
  });
  it('TC-M2-028 one-off, near limit and loan cards', () => {
    const a = run([E(TODAY, 'expense', 900), E(TODAY, 'expense', 15000, 'c-rent', { fixedId: 'f-1' })], meta, { mode: 'year' });
    expect(a.kinds).toEqual(['top', 'oneoff']);
    expect(a.lines[1]).toEqual(['Biggest one-off expense', '₹900 · Food · 13 Dec']);
    const m: Meta = { ...meta, budgets: [{ ...plan(20000), w: { ...plan(20000).w, 'c-food': 0, 'c-petrol': 10 } }] };
    const off = Object.fromEntries(meta.categories.map((c) => [c.id, 0]));
    m.categories = meta.categories.map((c) => ({ ...c, pct: off[c.id] }));
    const b = run([E(TODAY, 'expense', 1700, 'c-petrol'), loan('2026-12-01', 5000, '2026-12-15', { person: 'Arun K' })], m);
    expect(b.kinds).toEqual(['top', 'near', 'owes', 'oneoff']);
    expect(b.lines[1]).toEqual(['Petrol: 85% used', '₹300 left · ₹15 a day · 19 days to go']);
    expect(b.lines[2]).toEqual(['Arun K owes you ₹5,000', 'Due · 15 Dec']);
    expect(run([E('2026-11-03', 'expense', 1700, 'c-petrol')], { ...m, budgets: [{ ...m.budgets[0], id: 'b-2026-11', ym: '2026-11' }] }, { ym: '2026-11' })
      .lines).toContainEqual(['Petrol: 85% used', '₹300 left']);
    expect(run([loan(TODAY, 1, '2026-12-01')]).lines).toContainEqual(['P1 owes you ₹1', 'Overdue · 1 Dec']);
  });
  it('TC-M2-029 TC-M2-N07 nothing to say; a loan with no due date gives no card', () => {
    expect(run([]).kinds).toEqual([]);
    expect(run([loan(TODAY, 1, null)]).kinds).toEqual([]);
  });
});

describe('empty state and sample data', () => {
  it('TC-M2-029 hasData', () => {
    expect(hasData([E(TODAY, 'expense', 1, 'c-food', { deleted: true })], [2026], [2026])).toBe(false);
    expect(hasData([], [2024], [2026])).toBe(true);
    expect(hasData([], [2026], [2026])).toBe(false);
    expect(hasData([E(TODAY, 'expense', 1)], [2026], [2026])).toBe(true);
  });
  const gen = (today = TODAY) => {
    let n = 0;
    const spy = vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `0-0-0-0-${n++}`);
    const out = sampleData(today, meta);
    spy.mockRestore();
    return out;
  };
  it('TC-M2-030 TC-M2-P12 12 repeatable months ending today', () => {
    const s = gen();
    expect(gen()).toEqual(s);
    const months = [...new Set(s.entries.map((e) => e.date.slice(0, 7)))].sort();
    expect([months.length, months[0], months[11]]).toEqual([12, '2026-01', '2026-12']);
    expect(s.entries.every((e) => e.date <= TODAY && !('userId' in e) && !('skip' in e))).toBe(true);
    expect(s.entries.every((e) => meta.categories.find((c) => c.id === e.catId)?.kind === e.kind)).toBe(true);
    const fixedIds = s.entries.filter((e) => e.fixedId).map((e) => e.id);
    expect(fixedIds.length).toBeGreaterThan(20);
    expect(fixedIds.every((id) => /^e-fix-.+-\d{4}-\d{2}$/.test(id))).toBe(true);
    const salary = s.entries.filter((e) => e.catId === 'c-salary').sort((a, b) => a.date.localeCompare(b.date));
    expect(salary.map((e) => e.amount)).toEqual([...Array(4).fill(60000), ...Array(8).fill(65000)]);
    expect(loans(s.entries, 'receivable', TODAY).list.map((x) => x.state).sort()).toEqual(['overdue', 'pending', 'pending', 'pending']);
    expect(loans(s.entries, 'payable', TODAY).count).toBe(2);
  });
  it('TC-M2-030 both fixed costs are active this month; deleted categories are skipped', () => {
    const s = gen();
    expect(fixedFor({ ...meta, fixed: s.fixed }, '2026-12').map((f) => [f.name, f.until]))
      .toEqual([['House rent', null], ['Car loan EMI', '2029-01']]);
    const noFood = { ...meta, categories: meta.categories.map((c) => (c.id === 'c-food' ? { ...c, deleted: true } : c)) };
    expect(sampleData(TODAY, noFood).entries.some((e) => e.catId === 'c-food')).toBe(false);
  });
  it('TC-M2-031 one full recompute of 3,000 entries is under 50 ms', () => {
    const es = Array.from({ length: 3000 }, (_, i) => E(`2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
      ['expense', 'income', 'receivable'][i % 3], 100 + i, ['c-food', 'c-salary', 'c-hand-loan-given'][i % 3], { status: 'open', due: TODAY }));
    const m = budgetMeta();
    const run = () => {
      const t0 = performance.now();
      const f = normFilter({ mode: 'year' }, TODAY, m), sel = select(es, f), cats = byCategory(sel, m.categories);
      kpis(sel); trend(sel, f); loans(es, 'receivable', TODAY); loans(es, 'payable', TODAY); yearOptions(es, [2026], TODAY);
      fixedComingUp(m, es, TODAY); hasData(es, [2026], [2026]);
      insights({ f, all: es, sel, cats, usage: budgetUsage(m, es, sel, f), plan: null, categories: m.categories, fmt }, TODAY);
      return performance.now() - t0;
    };
    // Fastest of 30 warm runs: a single cold call also times the JIT and the other test workers.
    run(); run();
    expect(Math.min(...Array.from({ length: 30 }, run))).toBeLessThan(50);
  });
});
