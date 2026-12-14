// M7 route guard (M7-LLD §3.3): signed-in check + M1 onboardingStep + route table.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Meta } from './store/local.ts';

const auth = vi.hoisted(() => ({ user: null as null | { sub: string } }));
vi.mock('./auth/google.ts', () => ({ authState: () => ({ user: auth.user }), signOut: vi.fn(), ensureToken: vi.fn(), invalidateToken: vi.fn() }));

const pending = vi.hoisted(() => ({ sub: null as null | string })); // the user Drive confirmed as new
vi.mock('./views/Login.svelte', () => ({ default: {}, pendingSub: () => pending.sub }));

// A real store is not needed: render() only reads meta and the boot pointer.
const data = vi.hoisted(() => ({ meta: null as unknown }));
vi.mock('./store/local.ts', async (orig) => ({ ...(await orig<typeof import('./store/local.ts')>()), getMeta: () => data.meta }));

const { guard, onChange } = await import('./main.ts');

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

describe('onChange (sync merge while a field is focused)', () => {
  // Minimal DOM: a focused input, a hash and location.replace.
  function focused(hash: string) {
    const listeners: string[] = [];
    const location = { hash, replace: vi.fn((r: string) => { location.hash = r; }) };
    vi.stubGlobal('location', location);
    vi.stubGlobal('document', { activeElement: { tagName: 'INPUT' }, addEventListener: (ev: string) => listeners.push(ev),
      documentElement: { dataset: {} }, getElementById: () => null, querySelector: () => null });
    vi.stubGlobal('scrollTo', () => {});
    localStorage.setItem('paisaflow-boot', JSON.stringify({ sub: '1', lang: 'en', theme: 'light' }));
    return { location, listeners };
  }

  it('TC-M1-106b step becomes done → renders at once to #dashboard', () => {
    const { location, listeners } = focused('#welcome/income');
    data.meta = metaFor('done');
    onChange('sync');
    expect(location.hash).toBe('#dashboard');
    expect(listeners).toEqual([]);
  });

  it('TC-M1-106b a merge that keeps the route waits for the field to lose focus', () => {
    const { location, listeners } = focused('#welcome/income');
    data.meta = metaFor('income');
    onChange('sync');
    expect(location.replace).not.toHaveBeenCalled();
    expect(listeners).toEqual(['focusout']);
  });
});
