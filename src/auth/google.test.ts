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

describe('ensureToken / invalidateToken (M7 bridge)', () => {
  beforeEach(() => vi.unstubAllGlobals());

  function countingGis(resp: object) {
    const requests: object[] = [];
    const google = { accounts: { oauth2: {
      initTokenClient: (cfg: { callback: (r: object) => void }) => ({ requestAccessToken: (o: object) => { requests.push(o); cfg.callback(resp); } }),
      hasGrantedAllScopes: () => true,
    } } };
    vi.stubGlobal('google', google);
    vi.stubGlobal('window', { google });
    vi.stubGlobal('navigator', { onLine: true });
    return requests;
  }

  it('ensureToken returns cached token when ≥ 60 s remain, no GIS request', async () => {
    const requests = countingGis({ access_token: 't1', expires_in: 3600 });
    const auth = await freshAuth();
    expect(await auth.ensureToken()).toBe('t1');
    expect(await auth.ensureToken()).toBe('t1');
    expect(requests).toEqual([{ prompt: '' }]);
  });

  it('ensureToken silent failure → null, never throws', async () => {
    countingGis({ error: 'popup_failed_to_open' });
    const auth = await freshAuth();
    expect(await auth.ensureToken()).toBeNull();
  });

  it('invalidateToken → next ensureToken requests again', async () => {
    const requests = countingGis({ access_token: 't1', expires_in: 3600 });
    const auth = await freshAuth();
    await auth.ensureToken();
    auth.invalidateToken();
    await auth.ensureToken({ interactive: true });
    expect(requests).toHaveLength(2);
  });

  it('token with < 60 s left is renewed', async () => {
    const requests = countingGis({ access_token: 't1', expires_in: 30 });
    const auth = await freshAuth();
    await auth.ensureToken();
    await auth.ensureToken();
    expect(requests).toHaveLength(2);
  });
});

describe('revoke (M6 Delete my data, ADR-006)', () => {
  beforeEach(() => vi.unstubAllGlobals());
  it('TC-M6-019 revoke() calls GIS revoke with the in-memory token, then drops it', async () => {
    const revoke = vi.fn((_t: string, cb: () => void) => cb());
    let n = 0;
    const google = { accounts: { oauth2: {
      initTokenClient: (cfg: { callback: (r: object) => void }) => ({ requestAccessToken: () => cfg.callback({ access_token: 't' + ++n, expires_in: 3600 }) }),
      hasGrantedAllScopes: () => true, revoke,
    } } };
    vi.stubGlobal('google', google);
    vi.stubGlobal('window', { google });
    vi.stubGlobal('navigator', { onLine: true });
    const auth = await freshAuth();
    expect(await auth.ensureToken()).toBe('t1');
    await auth.revoke();
    expect(revoke).toHaveBeenCalledWith('t1', expect.any(Function));
    expect(await auth.ensureToken()).toBe('t2'); // token dropped
    await auth.revoke();
    await auth.revoke(); // no token: GIS not called again
    expect(revoke).toHaveBeenCalledTimes(2);
  });
});
