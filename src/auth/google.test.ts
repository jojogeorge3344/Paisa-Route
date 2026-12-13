// M1 auth unit tests: GIS and userinfo are faked; no test calls real Google.
import { describe, it, expect, vi, beforeEach } from 'vitest';

function fakeGis({ resp, granted = true }: { resp: object; granted?: boolean }) {
  const google = {
    accounts: {
      oauth2: {
        initTokenClient: (cfg: { callback: (r: object) => void }) => ({ requestAccessToken: () => cfg.callback(resp) }),
        hasGrantedAllScopes: () => granted,
      },
    },
  };
  vi.stubGlobal('google', google);
  vi.stubGlobal('window', { google });
  vi.stubGlobal('navigator', { onLine: true });
}

async function freshAuth() {
  vi.resetModules();
  return import('./google.ts');
}

describe('signIn', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('returns the user and keeps state in memory', async () => {
    fakeGis({ resp: { access_token: 't', expires_in: 3600 } });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ sub: '1', email: 'a@b.c', name: 'A' }) })));
    const auth = await freshAuth();
    await auth.initAuth();
    expect(await auth.signIn()).toEqual({ sub: '1', email: 'a@b.c', name: 'A', picture: undefined });
    expect(auth.authState().state).toBe('ready');
    auth.signOut();
    expect(auth.authState()).toEqual({ user: null, state: 'signedOut' });
  });

  it('maps a closed pop-up to CANCELLED', async () => {
    fakeGis({ resp: { error: 'popup_closed' } });
    const auth = await freshAuth();
    await auth.initAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('rejects when the Drive scope was not granted', async () => {
    fakeGis({ resp: { access_token: 't', expires_in: 3600 }, granted: false });
    const auth = await freshAuth();
    await auth.initAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'NO_DRIVE_SCOPE' });
  });

  it('rejects OFFLINE without opening the pop-up', async () => {
    fakeGis({ resp: { access_token: 't', expires_in: 3600 } });
    vi.stubGlobal('navigator', { onLine: false });
    const auth = await freshAuth();
    await auth.initAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'OFFLINE' });
  });
});
