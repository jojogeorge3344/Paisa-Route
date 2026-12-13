// M1-LLD §3.2 details and income rules (Test-Spec TC-M1-001…014; QA cases in titles).
import { describe, it, expect } from 'vitest';
import { COUNTRY_CODES, INCOME_CHIPS, JOBS, normaliseName, normalisePhone, parseIncome, validateDetails } from './validation.ts';

const base = { name: 'Akhil Raj', job: 'Student', cc: '+91', phone: '9876543210' };
const v = (patch: object) => validateDetails({ ...base, ...patch });
const MOBILE_IN = { ok: false, field: 'phone', message: 'Enter a valid 10-digit mobile number' };
const MOBILE = { ok: false, field: 'phone', message: 'Enter a valid mobile number' };
const INCOME = { ok: false, message: 'Enter your monthly income' };

describe('validateDetails', () => {
  it('TC-M1-001 / TC-M1-N05 one-char name', () =>
    expect(v({ name: '  A  ' })).toEqual({ ok: false, field: 'name', message: 'Enter your full name' }));
  it('TC-M1-002 / TC-M1-P04 / TC-M1-P05 name normalised; two chars accepted', () => {
    expect(v({ name: '  Akhil    Raj ' })).toEqual({ ok: true, value: { name: 'Akhil Raj', job: 'Student', phoneCc: '+91', phone: '9876543210' } });
    expect(v({ name: 'Al' }).ok).toBe(true);
  });
  it('TC-M1-003 / TC-M1-N06 job empty or unknown', () => {
    for (const job of ['', 'Pilot']) expect(v({ job })).toEqual({ ok: false, field: 'job', message: 'Tell us what you do' });
  });
  it('TC-M1-004 / TC-M1-N07 Other with blank job text', () =>
    expect(v({ job: 'Other', jobText: '   ' })).toEqual({ ok: false, field: 'jobText', message: 'Tell us what you do' }));
  it('TC-M1-005 / TC-M1-P06 Other stores the free text', () =>
    expect(v({ job: 'Other', jobText: ' Nurse ' })).toMatchObject({ ok: true, value: { job: 'Nurse' } }));
  it('TC-M1-006 / TC-M1-P04 phone strips spaces and -', () => {
    for (const phone of ['98765-43210', '98765 43210']) expect(v({ phone })).toMatchObject({ ok: true, value: { phone: '9876543210' } });
  });
  it('TC-M1-007 / TC-M1-N08 wrong first digit; unknown code treated as +91', () => {
    expect(v({ phone: '5876543210' })).toEqual(MOBILE_IN);
    expect(v({ cc: '+999', phone: '5876543210' })).toEqual(MOBILE_IN);
    expect(v({ cc: '+999' })).toMatchObject({ value: { phoneCc: '+91' } });
  });
  it('TC-M1-008 / TC-M1-N08 9 and 11 digits', () => {
    for (const phone of ['987654321', '98765432100']) expect(v({ phone })).toEqual(MOBILE_IN);
  });
  it('TC-M1-009 / TC-M1-N09 other codes: too short, too long, letters', () => {
    expect(v({ cc: '+971', phone: '12345' })).toEqual(MOBILE);
    expect(v({ cc: '+1', phone: '123456789012345' })).toEqual(MOBILE);
    expect(v({ cc: '+49', phone: '1234abc89' })).toEqual(MOBILE);
  });
  it('TC-M1-010 / TC-M1-P07 other codes: 6 and 14 digits', () => {
    expect(v({ cc: '+971', phone: '123456' }).ok).toBe(true);
    expect(v({ cc: '+44', phone: '12345678901234' }).ok).toBe(true);
  });
  it('TC-M1-011 / TC-M1-N10 first error only', () => {
    expect(v({ name: 'A', job: '', phone: '1' })).toMatchObject({ field: 'name' });
    expect(v({ job: '', phone: '1' })).toMatchObject({ field: 'job' });
  });
});

describe('parseIncome and constants', () => {
  it('TC-M1-012 / TC-M1-N11 not above zero', () => {
    for (const raw of ['', '0', '-500', 'abc', 'Infinity', null, undefined]) expect(parseIncome(raw)).toEqual(INCOME);
  });
  it('TC-M1-013 / TC-M1-N11 rounds to whole rupees', () => {
    expect(parseIncome('45000.6')).toEqual({ ok: true, value: 45001 });
    expect(parseIncome('0.4')).toEqual(INCOME);
  });
  it('TC-M1-014 / TC-M1-P09 grouped amount; chips', () => {
    expect(parseIncome('1,00,000')).toEqual({ ok: true, value: 100000 });
    expect(INCOME_CHIPS).toEqual([20000, 35000, 50000, 75000, 100000]);
  });
  it('TC-M1-003 lists (M1-LLD §3.2); normalisers accept null', () => {
    expect(JOBS).toHaveLength(8);
    expect(COUNTRY_CODES).toHaveLength(10);
    expect(COUNTRY_CODES[0]).toEqual(['+91', 'India']);
    expect([normaliseName(null), normalisePhone(undefined)]).toEqual(['', '']);
  });
});
