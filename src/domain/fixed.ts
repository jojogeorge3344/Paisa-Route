// M4 fixed-cost auto-post (M4-LLD §4, ADR-012). Pure except postDue, the one store-touching export (D-19).
import type { Entry, Fixed, Meta } from '../store/local.ts';
import { entriesBetween, getDevice, getEntry, getMeta, insertIfAbsent } from '../store/local.ts';
import { daysInMonth, fixedFor } from './budget.ts';

export const pad = (n: number) => String(n).padStart(2, '0');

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

type Existing = (id: string) => Entry | undefined;

// LLD §4.4 (D-21). existing(id) includes tombstones; liveFixedIn(ym) = fixedIds of live entries dated in ym.
// Any record under the id, live, edited or deleted, blocks a re-post; so does a live entry moved in (OP-M4-9).
export function dueFixed(meta: Meta | null, existing: Existing, today: string, liveFixedIn: (ym: string) => Set<string>, deviceId: string): Entry[] {
  const out: Entry[] = [];
  for (const ym of monthsToCheck(today)) {
    const moved = liveFixedIn(ym);
    for (const f of fixedFor(meta, ym)) {
      const date = postDate(f, ym), id = fixedEntryId(f.id, ym);
      if (date > today || existing(id) || moved.has(f.id)) continue;
      const cat = meta?.categories.find((c) => c.id === f.catId && !c.deleted);
      out.push({ id, date, typeId: cat?.typeId || 't-exp', kind: 'expense', catId: f.catId, amount: f.amount, note: f.name, fixedId: f.id,
        person: null, due: null, status: null, settledOn: null, updatedAt: 0, deviceId, deleted: false });
    }
  }
  return out;
}

// LLD §4.6 (D-21): fixed valid in ym with no record under its id and no live entry for it in ym; by day.
export function upcomingFixed(meta: Meta | null, monthEntries: Entry[], ym: string, _today: string, existing: Existing): { fixed: Fixed; date: string }[] {
  const posted = new Set(monthEntries.filter((e) => !e.deleted && e.fixedId).map((e) => e.fixedId));
  return fixedFor(meta, ym).filter((f) => !posted.has(f.id) && !existing(fixedEntryId(f.id, ym)))
    .map((f) => ({ fixed: f, date: postDate(f, ym) })).sort((a, b) => a.date.localeCompare(b.date));
}

// LLD §4.5. The one impure export in domain/ (D-19): reads the store, then inserts through insertIfAbsent,
// which never restamps and treats a tombstone as present (ADR-012), so any number of runs or devices post once.
// Never rejects: on any failure it logs and returns 0; the next trigger retries (LLD §6).
export async function postDue(today: string = localToday()): Promise<number> {
  try {
    const meta = getMeta();
    if (!meta) return 0;
    const deviceId = getDevice().deviceId;
    const live = new Map(monthsToCheck(today).map((ym) => [ym,
      new Set(entriesBetween(ym + '-01', ym + '-31').map((e) => e.fixedId).filter((x): x is string => !!x))]));
    let n = 0;
    for (const rec of dueFixed(meta, getEntry, today, (ym) => live.get(ym) ?? new Set(), deviceId)) if (await insertIfAbsent(rec)) n++;
    return n;
  } catch (e) {
    console.error('postDue', e);
    return 0;
  }
}
