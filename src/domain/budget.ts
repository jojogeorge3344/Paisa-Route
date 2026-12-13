// M3 budget maths (M3-LLD §3, ADR-010). Pure (L2): data in, data out; `ym` and `today` are always passed in.
import type { Budget, Category, Entry, Fixed, Meta } from '../store/local.ts';

export type BudgetInput = Pick<Budget, 'id' | 'ym' | 'salary' | 'w'>;

const isLive = (r: { deleted?: boolean }) => r.deleted !== true;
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
