import { describe, it, expect } from 'vitest';
import { entriesFile, yearOfFile, SEED_IDS, BACKOFF_MS, DEBOUNCE_MS, PULL_MS, TOMBSTONE_TTL_MS, SCHEMA, META_FILE } from './config.ts';

describe('config', () => {
  it('entriesFile / yearOfFile', () => {
    expect(entriesFile(2026)).toBe('paisaflow-entries-2026.json');
    expect(yearOfFile('paisaflow-entries-2026.json')).toBe(2026);
    expect(yearOfFile('paisaflow-meta.json')).toBeNull();
    expect(META_FILE).toBe('paisaflow-meta.json');
  });

  it('R-M7-2 timing constants', () => {
    expect([SCHEMA, DEBOUNCE_MS, PULL_MS, TOMBSTONE_TTL_MS]).toEqual([1, 3000, 300000, 90 * 86_400_000]);
    expect(BACKOFF_MS).toEqual([5000, 30000, 120000, 600000]);
  });

  it('TC-M7-042 SEED_IDS = the 21 ids of M6-LLD §2.2', () => {
    expect(SEED_IDS.size).toBe(21);
    expect([...SEED_IDS]).toEqual(['t-exp', 't-inc', 't-rcv', 't-pay', 't-sav', 'c-rent', 'c-loan-emi', 'c-food', 'c-petrol',
      'c-car-service', 'c-mobile-recharge', 'c-electricity', 'c-shopping', 'c-entertainment', 'c-medical-misc',
      'c-emergency-fund', 'c-sip', 'c-salary', 'c-bonus-extra-income', 'c-hand-loan-given', 'c-borrowed']);
  });
});
