// M1 onboarding rules (M1-LLD §3.3, ADR-008). Pure. M7 creates onboardingStep only (D-12); M1 Task 2 adds the rest.
import type { Meta } from '../store/local.ts';

export function onboardingStep(meta: Meta | null): 'details' | 'income' | 'done' {
  const p = meta?.profile;
  if (!p || !p.job || !p.phone) return 'details';
  if (!((p.monthlyIncome ?? 0) > 0) || !p.onboardedAt) return 'income';
  return 'done';
}
