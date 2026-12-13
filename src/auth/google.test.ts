// M1 auth unit tests: GIS and userinfo are faked; no test calls real Google.
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Reply = { access_token?: string; expires_in?: number; error?: string; errorType?: string } | null;
const tokenReply = (access_token = 't', expires_in = 3600): Reply => ({ access_token, expires_in });

// One reply per token request (the last one repeats). `errorType` goes to error_callback; null holds the request.
function fakeGis(replies: Reply[], { granted = true } = {}) {
  const calls: object[] = [];
  const held: ((r: object) => void)[] = [];
  const revoke = vi.fn((_t: string, cb: () => void) => cb());
  const google = { accounts: { oauth2: {
    initTokenClient: (cfg: { callback: (r: object) => void; error_callback: (e: { type: string }) => void }) => ({
      requestAccessToken: (opts: object) => {
        const r = replies.length > 1 ? replies.shift()! : replies[0];
        calls.push(opts);
        if (r === null) held.push(cfg.callback);
        else if (r.errorType) cfg.error_callback({ type: r.errorType });
        else cfg.callback(r);
      },
    }),
    hasGrantedAllScopes: () => granted,
    revoke,
  } } };
  vi.stubGlobal('google', google);
  vi.stubGlobal('window', { google });
  vi.stubGlobal('navigator', { onLine: true });
  return { calls, held, revoke };
}

const userinfo = (...subs: string[]) => {
  const fn = vi.fn(async () => {
    const sub = subs.length > 1 ? subs.shift()! : subs[0] ?? '1';
    return { ok: true, json: async () => ({ sub, email: 'a@b.c', name: 'A' }) };
  });
  vi.stubGlobal('fetch', fn);
  return fn;
};

async function freshAuth() {
  vi.resetModules();
  const auth = await import('./google.ts');
  await auth.initAuth();
  return auth;
}

describe('signIn', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('returns the user and keeps state in memory', async () => {
    fakeGis([tokenReply()]);
    userinfo('1');
    const auth = await freshAuth();
    expect(await auth.signIn()).toEqual({ sub: '1', email: 'a@b.c', name: 'A', picture: undefined });
    expect(auth.authState().state).toBe('ready');
    auth.signOut();
    expect(auth.authState()).toEqual({ user: null, state: 'signedOut' });
  });

  it.each([
    ['TC-M1-019 / TC-M1-N01 popup_closed via error_callback', { errorType: 'popup_closed' }, 'CANCELLED'],
    ['TC-M1-019 access_denied response', { error: 'access_denied' }, 'CANCELLED'],
    ['POPUP_BLOCKED popup_failed_to_open', { errorType: 'popup_failed_to_open' }, 'POPUP_BLOCKED'],
  ])('%s', async (_n, reply, code) => {
    fakeGis([reply]);
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code });
    expect(auth.authState().state).toBe('signedOut');
  });

  it('TC-M1-020 / TC-M1-N04 no Drive scope: userinfo not called, no token', async () => {
    fakeGis([tokenReply()], { granted: false });
    const fetch = userinfo();
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'NO_DRIVE_SCOPE' });
    expect(fetch).not.toHaveBeenCalled();
    expect(auth.authState().state).toBe('signedOut');
  });

  it('TC-M1-N02 rejects OFFLINE without opening the pop-up', async () => {
    const { calls } = fakeGis([tokenReply()]);
    vi.stubGlobal('navigator', { onLine: false });
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'OFFLINE' });
    expect(calls).toEqual([]);
  });

  it('TC-M1-N01 userinfo failure → NETWORK', async () => {
    fakeGis([tokenReply()]);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'NETWORK' });
  });

  it('TC-M1-019 onAuthState replays the current state, emits ready after signIn and unsubscribes', async () => {
    fakeGis([tokenReply()]);
    userinfo('1');
    const auth = await freshAuth();
    const fn = vi.fn();
    const off = auth.onAuthState(fn);
    expect(fn).toHaveBeenLastCalledWith({ user: null, state: 'signedOut' });
    await auth.signIn();
    expect(fn).toHaveBeenLastCalledWith({ user: expect.objectContaining({ sub: '1' }), state: 'ready' });
    off();
    auth.signOut();
    expect(fn).toHaveBeenCalledTimes(2);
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
