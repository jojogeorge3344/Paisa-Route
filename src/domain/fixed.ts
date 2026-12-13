// M4 fixed-cost auto-post (M4-LLD §4, ADR-012). Pure except postDue, the one store-touching export (D-19).
import type { Fixed } from '../store/local.ts';
import { daysInMonth } from './budget.ts';

const pad = (n: number) => String(n).padStart(2, '0');

// D-20: local calendar day from local fields only; toISOString() would give yesterday before 05:30 IST.
export const localToday = (now: Date = new Date()): string => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export const fixedEntryId = (fixedId: string, ym: string): string => `e-fix-${fixedId}-${ym}`;

// FR-20: day 31 falls back to the month's last day.
export const postDate = (fixed: Fixed, ym: string): string => `${ym}-${pad(Math.min(fixed.day, daysInMonth(ym)))}`;

// OP-M4-7, OP-M4-8: previous and current month only.
export function monthsToCheck(today: string): [string, string] {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  return [prev, today.slice(0, 7)];
}
