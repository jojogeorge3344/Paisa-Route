// @vitest-environment jsdom
// M1 wrong-account banner on the sync chip (D-36, design D6).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';

type Snap = { user: { email: string } | null; state: string; error?: 'WRONG_ACCOUNT' };
const fake = vi.hoisted(() => ({
  snap: { user: null, state: 'signedOut' } as Snap, fns: new Set<(s: Snap) => void>(), now: vi.fn(),
  meta: { profile: { email: 'a@b.c' } },
}));
vi.mock('../auth/google.ts', () => ({ onAuthState: (fn: (s: Snap) => void) => { fake.fns.add(fn); fn(fake.snap); return () => fake.fns.delete(fn); } }));
vi.mock('../store/local.ts', () => ({ getMeta: () => fake.meta }));
vi.mock('../store/sync.ts', () => ({ chipText: () => 'Tap to back up to Google Drive', now: fake.now }));

const { default: SyncChip } = await import('./SyncChip.svelte');
const emit = (s: Snap) => { fake.snap = s; for (const fn of fake.fns) fn(s); flushSync(); };
const status = { state: 'token' as const, lastOk: null, pending: 1, attempt: 0 };
const TEXT = "Choose a@b.c to back up this account's data.";

afterEach(() => { fake.snap = { user: null, state: 'signedOut' }; vi.clearAllMocks(); });

describe('SyncChip wrong account', () => {
  it('TC-M1-022 button shows the banner, a tap still syncs interactively, ready clears it', () => {
    const target = document.createElement('div');
    const c = mount(SyncChip, { target, props: { status } });
    flushSync();
    emit({ user: null, state: 'needsTap', error: 'WRONG_ACCOUNT' });
    const button = target.querySelector('button')!;
    expect(button.textContent).toBe(TEXT);
    button.click();
    expect(fake.now).toHaveBeenCalledWith({ interactive: true });
    emit({ user: null, state: 'ready' });
    expect(button.textContent).toBe('Tap to back up to Google Drive');
    unmount(c);
    expect(fake.fns.size).toBe(0);
  });

  it('TC-M1-022 a chip mounted after the event shows it, with the session email first', () => {
    fake.snap = { user: { email: 'me@b.c' }, state: 'needsTap', error: 'WRONG_ACCOUNT' };
    const target = document.createElement('div');
    const c = mount(SyncChip, { target, props: { status } });
    flushSync();
    expect(target.textContent).toBe("Choose me@b.c to back up this account's data.");
    unmount(c);
  });
});
