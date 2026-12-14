// M7 route guard (M7-LLD §3.3): signed-in check + M1 onboardingStep + route table.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Meta } from './store/local.ts';

const auth = vi.hoisted(() => ({ user: null as null | { sub: string } }));
vi.mock('./auth/google.ts', () => ({ authState: () => ({ user: auth.user }), signOut: vi.fn(), ensureToken: vi.fn(), invalidateToken: vi.fn() }));

const pending = vi.hoisted(() => ({ sub: null as null | string })); // the user Drive confirmed as new
vi.mock('./views/Login.svelte', () => ({ default: {}, pendingSub: () => pending.sub }));

const { guard } = await import('./main.ts');

const metaFor = (step: string): Meta | null => step === 'details' ? null : {
  types: [], categories: [], fixed: [], budgets: [],
  profile: { job: 'Salaried employee', phone: '9876543210', ...(step === 'done' ? { monthlyIncome: 50000, onboardedAt: '2026-12-13T10:00:00Z' } : {}) },
};

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
});

describe('guard', () => {
  it.each([ // [boot sub, step, route, auth user, expected]
    [null, 'details', '#tracker', null, '#login'], ['1', 'details', '#dashboard', null, '#welcome'], ['1', 'income', '#dashboard', null, '#welcome/income'],
    ['1', 'done', '#login', null, '#dashboard'], ['1', 'done', '#nonsense', null, '#dashboard'], ['1', 'done', '#settings/details', null, '#settings/details'],
    [null, 'details', '#welcome', { sub: '1' }, '#welcome'], ['1', 'done', '', null, '#dashboard'], ['1', 'done', '#budget?ready=1', null, '#budget?ready=1'],
    ['1', 'done', '#welcome/income', null, '#dashboard'], [null, 'done', '#settings/lang', { sub: '1' }, '#settings/lang'],
    ['1', 'income', '#reports', null, '#welcome/income'], ['1', 'done', '#welcome', null, '#dashboard'], // TC-M1-017
    [null, 'details', '#welcome', { sub: '1' }, '#login', null], // restore running or failed (TC-M1-107)
    [null, 'details', '#welcome', { sub: '2' }, '#login'], // another account than the confirmed one
  ])('TC-M7-029 / TC-M7-N08 / TC-M7-N09 / TC-M1-017 / TC-M1-N12 guard %s %s %s %o → %s', (sub, step, route, user, expected, confirmed: string | null = '1') => {
    pending.sub = confirmed;
    localStorage.setItem('paisaflow-boot', JSON.stringify({ sub, lang: 'en', theme: 'light' }));
    auth.user = user;
    expect(guard(route as string, metaFor(step as string))).toBe(expected);
  });
});
