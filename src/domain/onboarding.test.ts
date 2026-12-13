import { describe, it, expect } from 'vitest';
import { onboardingStep } from './onboarding.ts';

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
