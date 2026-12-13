// M6 dictionary rows (C5, D-01): every M6 key has a row; keys taken from the mockup keep all 6 languages.
import { describe, it, expect } from 'vitest';
import { ROWS } from './dict.ts';

const rowFor = (k: string) => ROWS.find((r) => r[0] === k);

// Mockup rows: English + ml, hi, kn, ta, de.
const M6_MOCKUP = ['Language preference', 'The whole app switches to the language you pick.', 'Language changed', 'Active',
  "PDF reports use English (German when German is picked), because PDF fonts can't show Indian scripts. Excel files follow the language you pick."];
// New keys, English only until translated (Translation backlog, Decisions.md).
const M6_NEW: string[] = [];

describe('M6 dictionary', () => {
  it.each(M6_MOCKUP)('TC-M6-117 mockup key keeps 6 languages: %s', (k) => {
    expect(rowFor(k)).toHaveLength(6);
    expect(rowFor(k)!.every((s) => s.trim() !== '')).toBe(true);
  });
  it.each(M6_NEW.length ? M6_NEW : ['Uncategorised'])('TC-M6-117 key has a row: %s', (k) => expect(rowFor(k)?.[0]).toBe(k));
});
