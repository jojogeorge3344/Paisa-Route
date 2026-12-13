// M3 budget maths (M3-LLD §3, ADR-010). Pure (L2): data in, data out; `ym` and `today` are always passed in.
import type { Budget, Category } from '../store/local.ts';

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
