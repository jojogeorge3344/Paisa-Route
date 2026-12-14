// M3 budget maths (M3-LLD §3, ADR-010). Pure (L2): data in, data out; `ym` and `today` are always passed in.
import type { Budget, Category, Entry, Fixed, Meta } from '../store/local.ts';

export type BudgetInput = Pick<Budget, 'id' | 'ym' | 'salary' | 'w'>;

export const isYm = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isLive = (r: { deleted?: boolean }) => r.deleted !== true;
const flexKinds = (c: Category) => c.kind === 'expense' || c.kind === 'saving';

export const budgetId = (ym: string): string => 'b-' + ym;

// Default % of live expense/saving categories; the caller saves it (M1 S3, Reset).
export function createInitialBudget(ym: string, income: number, categories: Category[]): BudgetInput {
  const w: Record<string, number> = {};
  for (const c of categories) if (isLive(c) && flexKinds(c) && (c.pct ?? 0) > 0) w[c.id] = c.pct!;
  return { id: budgetId(ym), ym, salary: income, w };
}

// Whole rupees ≥ 0; anything else counts as 0 (LLD §5, D-17).
export function toSalary(text: string): number {
  const n = Math.trunc(Number(text));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export const clampPct = (v: number): number => (Number.isFinite(v) ? Math.min(100, Math.max(0, Math.trunc(v))) : 0);

const livePlan = (meta: Meta | null, ym: string): Budget | undefined =>
  meta?.budgets?.find((b) => b.id === budgetId(ym) && isLive(b));

// Live, active fixed costs whose [from, until] window contains ym (string compare of YYYY-MM is valid).
export const fixedFor = (meta: Meta | null, ym: string): Fixed[] =>
  (meta?.fixed ?? []).filter((f) => isLive(f) && f.active && f.from <= ym && (f.until == null || f.until >= ym));

// `??`, never `||`: a saved 0 must beat a non-zero default (review focus 1).
export function weightsFor(meta: Meta | null, ym: string): Record<string, number> {
  const plan = livePlan(meta, ym), w: Record<string, number> = {};
  for (const c of meta?.categories ?? []) {
    if (!isLive(c) || !flexKinds(c)) continue;
    const v = plan?.w[c.id] ?? c.pct ?? 0;
    if (v > 0) w[c.id] = v;
  }
  return w;
}

// Salary chain (LLD §3.2, ADR-010 §2): this month's plan → salary entries → latest earlier plan → profile → 0.
export function salaryFor(meta: Meta | null, entries: Entry[], ym: string): number {
  const plan = livePlan(meta, ym);
  if (plan) return plan.salary;
  let s = 0;
  for (const e of entries) if (isLive(e) && e.kind === 'income' && e.catId === 'c-salary' && e.date.startsWith(ym)) s += e.amount;
  if (s > 0) return s;
  let prev: Budget | undefined;
  for (const b of meta?.budgets ?? []) if (isLive(b) && b.ym < ym && (!prev || b.ym > prev.ym)) prev = b;
  if (prev) return prev.salary;
  return meta?.profile?.monthlyIncome || 0;
}

export interface Plan {
  salary: number; fixed: Fixed[]; fixedTotal: number; fixedByCat: Record<string, number>;
  w: Record<string, number>; wsum: number; flexible: number; limits: Record<string, number>;
  needs: number; wants: number; saveTotal: number; spendLimit: number; saved: boolean;
}

// LLD §3.5: fixed first, the rest split by %; each limit rounded to whole rupees (ADR-010 §3, OP-M3-1, OP-M3-3).
export function calcBudget(salary: number, fixed: Fixed[], w: Record<string, number>, categories: Category[]): Plan {
  const fixedByCat: Record<string, number> = {};
  let fixedTotal = 0;
  for (const f of fixed) { fixedTotal += f.amount; fixedByCat[f.catId] = (fixedByCat[f.catId] ?? 0) + f.amount; }
  const flexible = Math.max(0, salary - fixedTotal);
  const limits: Record<string, number> = { ...fixedByCat };
  let wsum = 0;
  for (const [c, v] of Object.entries(w)) { wsum += v; limits[c] = (fixedByCat[c] ?? 0) + Math.round((flexible * v) / 100); }
  const byId = new Map(categories.filter(isLive).map((c) => [c.id, c]));
  let needs = 0, wants = 0, saveTotal = 0, spendLimit = 0;
  for (const [id, v] of Object.entries(limits)) {
    const c = byId.get(id); // unknown id (deleted category) counts toward none
    if (!c) continue;
    if (!(id in fixedByCat)) { if (c.grp === 'need') needs += v; else if (c.grp === 'want') wants += v; }
    if (c.kind === 'saving') saveTotal += v;
    else if (c.kind === 'expense') spendLimit += v;
  }
  return { salary, fixed, fixedTotal, fixedByCat, w, wsum, flexible, limits, needs, wants, saveTotal, spendLimit, saved: false };
}

export const pctOfSalary = (v: number, salary: number): number => (salary > 0 ? (v / salary) * 100 : 0);
export const daysInMonth = (ym: string): number => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
// Floor: a safe-to-spend figure must not overstate (TC-M3-002).
export const perDay = (limit: number, ym: string): number => Math.floor(limit / daysInMonth(ym));

// Overall LLD §7 contract for M2, M5, M6.
export function budgetFor(meta: Meta | null, entries: Entry[], ym: string): Plan {
  const cats = (meta?.categories ?? []).filter(isLive);
  return { ...calcBudget(salaryFor(meta, entries, ym), fixedFor(meta, ym), weightsFor(meta, ym), cats), saved: !!livePlan(meta, ym) };
}

// Live expense entries in ym, auto-posted fixed entries included (LLD §3.7).
export function spentByCat(entries: Entry[], ym: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) if (isLive(e) && e.kind === 'expense' && e.catId && e.date.startsWith(ym)) out[e.catId] = (out[e.catId] ?? 0) + e.amount;
  return out;
}

// `today` is kept for the LLD §3.8 signature only.
export const fixedStatus = (fixed: Fixed, entries: Entry[], ym: string, _today: string): 'paid' | 'upcoming' =>
  entries.some((e) => isLive(e) && e.fixedId === fixed.id && e.date.startsWith(ym)) ? 'paid' : 'upcoming';
