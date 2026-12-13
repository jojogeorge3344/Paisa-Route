process.env.TZ = 'Asia/Kolkata'; // Review Focus 1: local date, never UTC
// M4 fixed-cost auto-post (M4-LLD §4, ADR-012). Today is passed in.
import { describe, expect, test } from 'vitest';
import { fixedEntryId, localToday, monthsToCheck, postDate } from './fixed.ts';
import type { Fixed } from '../store/local.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const f1: Fixed = { id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: null, active: true, ...live };
const fx = (p: Partial<Fixed>): Fixed => ({ ...f1, ...p });

describe('ids and dates', () => {
  test('TC-M4-P13 localToday is local at 00:30 IST', () => {
    expect(localToday(new Date(2026, 11, 13, 0, 30))).toBe('2026-12-13');
    expect(new Date(2026, 11, 13, 0, 30).toISOString().slice(0, 10)).toBe('2026-12-12'); // the UTC trap this avoids
  });
  test('TC-M4-026', () => expect(fixedEntryId('f-1', '2026-12')).toBe('e-fix-f-1-2026-12'));
  test('TC-M4-027 TC-M4-P13', () => {
    expect(['2026-04', '2027-02', '2028-02'].map((ym) => postDate(fx({ day: 31 }), ym))).toEqual(['2026-04-30', '2027-02-28', '2028-02-29']);
    expect(postDate(fx({ day: 5 }), '2026-12')).toBe('2026-12-05');
  });
  test('monthsToCheck', () => {
    expect(monthsToCheck('2026-12-13')).toEqual(['2026-11', '2026-12']);
    expect(monthsToCheck('2027-01-02')).toEqual(['2026-12', '2027-01']);
  });
});
