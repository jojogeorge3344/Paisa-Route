import { describe, it, expect } from 'vitest';
import { currentYm, newMeta, onboardingStep } from './onboarding.ts';
import { seedMeta } from './settings.ts';

const meta = (profile: object | undefined) => ({ types: [], categories: [], fixed: [], budgets: [], profile });

describe('onboardingStep (M1-LLD §3.3)', () => {
  it('onboardingStep: no job/phone → details; no income/onboardedAt → income; else done', () => {
    expect(onboardingStep(null)).toBe('details');
    expect(onboardingStep(meta(undefined))).toBe('details');
    expect(onboardingStep(meta({ job: 'Salaried employee' }))).toBe('details');
    expect(onboardingStep(meta({ job: 'x', phone: '9876543210' }))).toBe('income');
    expect(onboardingStep(meta({ job: 'x', phone: '1', monthlyIncome: 0, onboardedAt: '2026-12-13' }))).toBe('income');
    expect(onboardingStep(meta({ job: 'x', phone: '1', monthlyIncome: 50000 }))).toBe('income');
    expect(onboardingStep(meta({ job: 'x', phone: '1', monthlyIncome: 50000, onboardedAt: '2026-12-13T15:40:00Z' }))).toBe('done');
  });
});

const details = { name: 'Akhil Raj', job: 'Student', phoneCc: '+91', phone: '9876543210' };
const NOW = 1797177600000;

describe('newMeta / currentYm (M1-LLD §2, §3.3)', () => {
  it('TC-M1-015 onboardingStep details; TC-M1-016 / TC-M1-P10 income then done', () => {
    expect(onboardingStep(meta({ phone: '9876543210' }))).toBe('details');
    expect(onboardingStep(meta({ ...details, onboardedAt: '2026-12-13T10:00:00Z' }))).toBe('income');
  });
  it('TC-M1-018 newMeta: profile, seeds as given, prefs, no income', () => {
    const user = { sub: '1098', email: 'akhil@gmail.com', name: 'G', picture: 'p' };
    const m = newMeta(user, details, { lang: 'ml', theme: 'dark' }, seedMeta(), NOW, 'd-1');
    expect(m.profile).toStrictEqual({ sub: '1098', email: 'akhil@gmail.com', picture: 'p', ...details, updatedAt: NOW });
    expect(m.types.map((x) => x.id)).toEqual(['t-exp', 't-inc', 't-rcv', 't-pay', 't-sav']);
    expect(m.categories.map((c) => c.id)).toContain('c-food');
    expect(m.categories.every((c) => c.deviceId === 'seed' && c.updatedAt === 0)).toBe(true);
    expect(m.prefs).toEqual({ lang: 'ml', theme: 'dark', currency: '₹', miniSidebar: false, updatedAt: NOW });
    expect(m).toMatchObject({ schema: 1, fixed: [], budgets: [], sync: { lastWriter: 'd-1', writtenAt: NOW } });
  });
  it('TC-M1-018 newMeta without a signed-in user keeps no sub/email/picture; language defaults to en', () => {
    const m = newMeta(null, details, { theme: 'light' }, seedMeta(), NOW, 'd-1');
    expect(m.profile).toStrictEqual({ ...details, updatedAt: NOW });
    expect(m.prefs!.lang).toBe('en');
  });
  it('TC-M1-103 currentYm is local time', () => {
    expect(currentYm(new Date(2026, 11, 13))).toBe('2026-12');
    expect(currentYm(new Date(2027, 0, 1, 0, 5))).toBe('2027-01');
  });
});
