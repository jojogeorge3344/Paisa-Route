// M1 details and income rules (M1-LLD §3.2, FRD §4.2–4.3). Pure.
export const JOBS: readonly string[] = ['Salaried employee', 'Government employee', 'Business owner',
  'Self-employed / freelancer', 'Student', 'Homemaker', 'Retired', 'Other'];
export const COUNTRY_CODES: readonly [string, string][] = [['+91', 'India'], ['+971', 'UAE'], ['+966', 'Saudi Arabia'], ['+974', 'Qatar'],
  ['+965', 'Kuwait'], ['+968', 'Oman'], ['+1', 'USA / Canada'], ['+44', 'UK'], ['+49', 'Germany'], ['+61', 'Australia']];
export const INCOME_CHIPS: readonly number[] = [20000, 35000, 50000, 75000, 100000];

export const normaliseName = (s: string | null | undefined): string => (s ?? '').trim().replace(/\s+/g, ' ');
export const normalisePhone = (s: string | null | undefined): string => (s ?? '').replace(/[\s-]/g, '');

export type Details = { name: string; job: string; phoneCc: string; phone: string };
type Field = 'name' | 'job' | 'jobText' | 'phone';

// Checks name → job → phone and returns the first error only.
export function validateDetails(f: { name: string; job: string; jobText?: string; cc: string; phone: string }):
  { ok: true; value: Details } | { ok: false; field: Field; message: string } {
  const bad = (field: Field, message: string) => ({ ok: false as const, field, message });
  const name = normaliseName(f.name);
  if (name.length < 2) return bad('name', 'Enter your full name');
  const other = f.job === 'Other';
  const job = other ? normaliseName(f.jobText) : f.job;
  if (!JOBS.includes(f.job) || !job) return bad(other ? 'jobText' : 'job', 'Tell us what you do');
  const phoneCc = COUNTRY_CODES.some(([c]) => c === f.cc) ? f.cc : '+91';
  const phone = normalisePhone(f.phone);
  if (phoneCc === '+91' && !/^[6-9]\d{9}$/.test(phone)) return bad('phone', 'Enter a valid 10-digit mobile number');
  if (phoneCc !== '+91' && !/^\d{6,14}$/.test(phone)) return bad('phone', 'Enter a valid mobile number');
  return { ok: true, value: { name, job, phoneCc, phone } };
}

// OP-M1-6: decimals are rounded to whole rupees, then must be above 0.
export function parseIncome(raw: unknown): { ok: true; value: number } | { ok: false; message: string } {
  const value = Math.round(Number(String(raw ?? '').replace(/[,\s]/g, '')));
  return Number.isFinite(value) && value > 0 ? { ok: true, value } : { ok: false, message: 'Enter your monthly income' };
}
