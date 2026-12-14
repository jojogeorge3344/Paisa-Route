// M1 onboarding rules (M1-LLD §3.3, ADR-008). Pure.
import type { User } from '../auth/google.ts';
import type { Category, Meta, Theme, TypeRec } from '../store/local.ts';
import { SCHEMA } from '../config.ts';
import type { Details } from './validation.ts';

export function onboardingStep(meta: Meta | null): 'details' | 'income' | 'done' {
  const p = meta?.profile;
  if (!p || !p.job || !p.phone) return 'details';
  if (!((p.monthlyIncome ?? 0) > 0) || !p.onboardedAt) return 'income';
  return 'done';
}

// Meta created at S2 Continue. Seeds are copied as given so two devices create identical records.
// user is null on S2 after a reload (the session is in memory only).
export function newMeta(user: User | null, details: Details, prefs: { lang?: string; theme?: Theme },
  seeds: { types: TypeRec[]; categories: Category[] }, now: number, deviceId: string): Meta & { schema: number } {
  const who = user ? { sub: user.sub, email: user.email, picture: user.picture } : {};
  return {
    schema: SCHEMA,
    profile: { ...who, ...details, updatedAt: now },
    prefs: { lang: prefs.lang || 'en', theme: prefs.theme, currency: '₹', miniSidebar: false, updatedAt: now },
    types: seeds.types,
    categories: seeds.categories,
    fixed: [],
    budgets: [],
    sync: { lastWriter: deviceId, writtenAt: now },
  };
}

export const currentYm = (now: Date): string => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
