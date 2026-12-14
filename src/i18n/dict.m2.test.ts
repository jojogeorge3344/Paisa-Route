// M2 dictionary rows (D-01): the insight format strings have a row, so they can be translated.
import { describe, it, expect } from 'vitest';
import { ROWS } from './dict.ts';

describe('M2 dictionary', () => {
  it('TC-M2-P11 has a row for each insight format string', () => {
    const keys = new Set(ROWS.map((r) => r[0]));
    for (const k of ['{total} · {names}', '{m1}: {a}% · {m2}: {b}%', '{amount} · {cat} · {date}']) expect(keys, k).toContain(k);
  });
});
