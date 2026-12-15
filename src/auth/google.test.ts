// M1 auth unit tests: GIS and userinfo are faked; no test calls real Google.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const store = vi.hoisted(() => ({
  boot: { sub: null as string | null }, meta: null as null | { profile: { email: string } },
}));
const local = vi.hoisted(() => ({ outboxFiles: vi.fn(), clearBootSub: vi.fn(), close: vi.fn(), destroy: vi.fn() }));
const sync = vi.hoisted(() => ({ now: vi.fn(), stop: vi.fn() }));
vi.mock('../store/local.ts', () => ({ getBoot: () => store.boot, getMeta: () => store.meta, ...local }));
vi.mock('../store/sync.ts', () => sync);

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
  vi.stubGlobal('location', { hash: '#dashboard' });
  local.outboxFiles.mockReset().mockResolvedValue([]);
  local.clearBootSub.mockClear(); local.close.mockClear(); local.destroy.mockClear();
  sync.now.mockReset().mockResolvedValue(undefined);
  sync.stop.mockReset().mockReturnValue(new Promise(() => {})); // signOut must never wait for it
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

  it('TC-M1-P01 returns the user and keeps state in memory', async () => {
    fakeGis([tokenReply()]);
    userinfo('1');
    const auth = await freshAuth();
    expect(await auth.signIn()).toEqual({ sub: '1', email: 'a@b.c', name: 'A', picture: undefined });
    expect(auth.authState().state).toBe('ready');
    await auth.signOut();
    expect(auth.authState()).toEqual({ user: null, state: 'signedOut' });
  });

  it.each([
    ['TC-M1-019 / TC-M1-N01 popup_closed via error_callback', { errorType: 'popup_closed' }, 'CANCELLED'],
    ['TC-M1-019 access_denied response', { error: 'access_denied' }, 'CANCELLED'],
    ['TC-M1-019 popup_failed_to_open → POPUP_BLOCKED', { errorType: 'popup_failed_to_open' }, 'POPUP_BLOCKED'],
  ])('%s', async (_n, reply, code) => {
    fakeGis([reply]);
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code });
    expect(auth.authState().state).toBe('signedOut');
  });

  it.each([
    ['invalid Client ID is not "cancelled"', { error: 'invalid_client' }, 'CONFIG_INVALID', 'invalid_client'],
    ['origin mismatch is not "cancelled"', { error: 'origin_mismatch' }, 'CONFIG_INVALID', 'origin_mismatch'],
    ['an unknown OAuth error is not "cancelled"', { error: 'server_error' }, 'OAUTH_ERROR', 'server_error'],
    ['an unknown GIS error type is not "cancelled"', { errorType: 'unknown' }, 'OAUTH_ERROR', 'unknown'],
  ])('Google auth: %s', async (_n, reply, code, detail) => {
    fakeGis([reply]);
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code, detail });
    expect(auth.authState().state).toBe('signedOut');
  });

  it('Google auth: missing Client ID → CONFIG_MISSING, no pop-up', async () => {
    const { calls } = fakeGis([tokenReply()]);
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'CONFIG_MISSING' });
    expect(calls).toHaveLength(0);
    vi.unstubAllEnvs();
  });

  it('Google auth: userinfo without a sub is rejected, no session', async () => {
    fakeGis([tokenReply()]);
    userinfo('');
    const auth = await freshAuth();
    await expect(auth.signIn()).rejects.toMatchObject({ code: 'OAUTH_ERROR' });
    expect(auth.authState().user).toBeNull();
  });

  it('Google auth: account switch A → sign out → B gives B only, with B\'s own token', async () => {
    const { calls } = fakeGis([tokenReply('tokA'), tokenReply('tokB')]);
    const fetchFn = userinfo('subA', 'subB');
    const auth = await freshAuth();
    expect((await auth.signIn()).sub).toBe('subA');
    expect(await auth.ensureToken()).toBe('tokA');
    await auth.signOut();
    expect(auth.authState()).toEqual({ user: null, state: 'signedOut' }); // nothing of A is left to reuse
    expect((await auth.signIn()).sub).toBe('subB');
    expect(await auth.ensureToken()).toBe('tokB');
    expect(fetchFn.mock.calls.map((c) => (c as unknown as [string, { headers: { Authorization: string } }])[1].headers.Authorization))
      .toEqual(['Bearer tokA', 'Bearer tokB']);
    expect(calls).toHaveLength(2);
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
    await auth.signOut();
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

// Signed in as sub '1' with a token that lives `expiresIn` seconds; `later` answers the renewals.
async function signedInAuth(expiresIn: number, later: Reply[], subs = ['1'], opts = {}) {
  const gis = fakeGis([tokenReply('t1', expiresIn), ...later], opts);
  userinfo(...subs);
  const auth = await freshAuth();
  await auth.signIn();
  return { auth, ...gis };
}

describe('token renewal (M1-LLD §3.1)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    store.boot = { sub: null };
    store.meta = null;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('TC-M1-021a 5 min left → cached, GIS not called', async () => {
    const { auth, calls } = await signedInAuth(300, [tokenReply('t2')]);
    expect(await auth.ensureToken()).toBe('t1');
    expect(calls).toHaveLength(1);
  });

  it('TC-M1-021b 30 s left → silent renewal with login_hint, same sub → new token, ready', async () => {
    const { auth, calls } = await signedInAuth(30, [tokenReply('t2')]);
    expect(await auth.ensureToken()).toBe('t2');
    expect(calls[1]).toEqual({ prompt: '', login_hint: 'a@b.c' });
    expect(auth.authState().state).toBe('ready');
  });

  it('TC-M1-021c expired, silent request errors → null, needsTap, never rejects', async () => {
    const { auth } = await signedInAuth(0, [{ errorType: 'popup_failed_to_open' }]);
    expect(await auth.ensureToken()).toBeNull();
    expect(auth.authState().state).toBe('needsTap');
  });

  it('TC-M1-021 renewal without the Drive scope or with userinfo down → null, needsTap', async () => {
    const { auth } = await signedInAuth(0, [tokenReply('t2')]);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })));
    expect(await auth.ensureToken()).toBeNull();
    expect(auth.authState().state).toBe('needsTap');
  });

  it('TC-M1-022 renewed sub differs → null, token dropped, needsTap + WRONG_ACCOUNT until ready', async () => {
    const { auth, calls } = await signedInAuth(0, [tokenReply('t2')], ['1', '2', '2', '1']);
    const fn = vi.fn();
    auth.onAuthState(fn);
    expect(await auth.ensureToken()).toBeNull();
    expect(fn).toHaveBeenLastCalledWith({ user: expect.objectContaining({ sub: '1' }), state: 'needsTap', error: 'WRONG_ACCOUNT' });
    const late = vi.fn();
    auth.onAuthState(late)(); // a chip mounted later sees it too
    expect(late).toHaveBeenCalledWith(expect.objectContaining({ error: 'WRONG_ACCOUNT' }));
    expect(await auth.ensureToken()).toBeNull(); // asks Google again
    expect(calls).toHaveLength(3);
    expect(await auth.ensureToken()).toBe('t2');
    expect(fn.mock.lastCall![0]).toEqual({ user: expect.anything(), state: 'ready' });
  });

  it('TC-M1-022 after a reload the boot sub and profile email are expected', async () => {
    store.boot = { sub: '1' };
    store.meta = { profile: { email: 'kept@b.c' } };
    const { calls } = fakeGis([tokenReply('t2')]);
    userinfo('2', '1');
    const auth = await freshAuth();
    expect(await auth.ensureToken()).toBeNull();
    expect(calls[0]).toEqual({ prompt: '', login_hint: 'kept@b.c' });
    expect(auth.authState().state).toBe('needsTap');
    expect(await auth.ensureToken()).toBe('t2');
  });

  it('TC-M1-022 nobody signed in on the device → no token is accepted', async () => {
    fakeGis([tokenReply('t2')]);
    userinfo('1');
    const auth = await freshAuth();
    expect(await auth.ensureToken()).toBeNull();
    expect(auth.authState().state).toBe('signedOut');
  });

  it('TC-M1-021 invalidateToken forces renewal on the next ensureToken', async () => {
    const { auth, calls } = await signedInAuth(3600, [tokenReply('t2')]);
    auth.invalidateToken();
    expect(await auth.ensureToken()).toBe('t2');
    expect(calls).toHaveLength(2);
  });

  it('TC-M1-114 renewInteractive requests synchronously (gesture kept), even with a valid token', async () => {
    const { auth, calls } = await signedInAuth(3600, [tokenReply('t2')]);
    const p = auth.renewInteractive();
    expect(calls).toHaveLength(2);
    expect(await p).toBe('t2');
    void auth.ensureToken({ interactive: true });
    expect(calls).toHaveLength(3);
  });

  it('TC-M1-114 renewInteractive before Google loaded → null at once', async () => {
    fakeGis([tokenReply()]);
    const auth = await freshAuth();
    vi.stubGlobal('window', {});
    expect(await auth.renewInteractive()).toBeNull();
  });

  it('TC-M1-021 concurrent renewals share one request', async () => {
    const { auth, calls } = await signedInAuth(0, [tokenReply('t2')]);
    expect(await Promise.all([auth.ensureToken(), auth.ensureToken()])).toEqual(['t2', 't2']);
    expect(calls).toHaveLength(2);
  });

  it('TC-M1-021 superseded silent renewal → null, stores nothing, no state change', async () => {
    const { auth, held } = await signedInAuth(0, [null, null]);
    const silent = auth.ensureToken();
    const fn = vi.fn();
    auth.onAuthState(fn);
    const tap = auth.renewInteractive();
    await expect(silent).resolves.toBeNull();
    held[0]({ access_token: 'late', expires_in: 3600 }); // the old request answers afterwards
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
    held[1]({ access_token: 't3', expires_in: 3600 });
    expect(await tap).toBe('t3');
  });

  it('TC-M1-021 ensureToken during a pending sign-in resolves null and leaves it alone', async () => {
    const { calls, held } = fakeGis([null]);
    userinfo('1');
    const auth = await freshAuth();
    const signing = auth.signIn();
    expect(await auth.ensureToken()).toBeNull();
    expect(calls).toHaveLength(1);
    held[0]({ access_token: 't1', expires_in: 3600 });
    await expect(signing).resolves.toMatchObject({ sub: '1' });
  });

  it('TC-M1-021 a superseded sign-in rejects CANCELLED', async () => {
    store.boot = { sub: '1' };
    fakeGis([null, tokenReply('t2')]);
    userinfo('1');
    const auth = await freshAuth();
    const signing = auth.signIn();
    const tap = auth.renewInteractive();
    await expect(signing).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(await tap).toBe('t2');
  });
});

describe('revoke (M6 Delete my data, ADR-006)', () => {
  beforeEach(() => { vi.unstubAllGlobals(); store.boot = { sub: null }; });
  it('TC-M6-019 revoke() calls GIS revoke with the in-memory token, then drops it', async () => {
    const { auth, revoke } = await signedInAuth(3600, [tokenReply('t2')]);
    await auth.revoke();
    expect(revoke).toHaveBeenCalledWith('t1', expect.any(Function));
    expect(await auth.ensureToken()).toBe('t2'); // token dropped
    await auth.revoke();
    await auth.revoke(); // no token: GIS not called again
    expect(revoke).toHaveBeenCalledTimes(2);
  });
});

describe('signOut (M1-LLD §3.1, WF-07)', () => {
  beforeEach(() => { vi.unstubAllGlobals(); store.boot = { sub: null }; vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-13T10:00:00')); });
  afterEach(() => vi.useRealTimers());

  it('TC-M1-111 / TC-M1-P11 clears token and boot sub, keeps the database, no revoke, hash ""', async () => {
    const { auth, revoke } = await signedInAuth(3600, [tokenReply('t2')]);
    await auth.signOut(); // sync.stop() never resolves here
    expect(local.clearBootSub).toHaveBeenCalled();
    expect(local.close).toHaveBeenCalled();
    expect(local.destroy).not.toHaveBeenCalled();
    expect(sync.stop).toHaveBeenCalled();
    expect(sync.now).not.toHaveBeenCalled(); // empty outbox
    expect(revoke).not.toHaveBeenCalled();
    expect(auth.authState()).toEqual({ user: null, state: 'signedOut' });
    expect(location.hash).toBe('');
    await auth.revoke();
    expect(revoke).not.toHaveBeenCalled(); // token already cleared
  });

  it('TC-M1-111 flushes the outbox before stopping sync while the token is valid', async () => {
    const { auth } = await signedInAuth(3600, []);
    local.outboxFiles.mockResolvedValue([{ file: 'paisaflow-meta.json', seq: 1 }]);
    await auth.signOut();
    expect(sync.now.mock.invocationCallOrder[0]).toBeLessThan(sync.stop.mock.invocationCallOrder[0]);
    expect(local.close).toHaveBeenCalled();
  });

  it('TC-M1-111 does not wait longer than 3 s for a hung upload', async () => {
    const { auth } = await signedInAuth(3600, []);
    local.outboxFiles.mockResolvedValue([{ file: 'paisaflow-meta.json', seq: 1 }]);
    sync.now.mockReturnValue(new Promise(() => {}));
    let done = false;
    void auth.signOut().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(2999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(auth.authState().state).toBe('signedOut');
  });

  it('TC-M1-111 an expired token is not renewed just to flush; a closed database is fine', async () => {
    const { auth, calls } = await signedInAuth(0, []);
    local.outboxFiles.mockRejectedValue(new Error('Database not open'));
    await expect(auth.signOut()).resolves.toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(sync.now).not.toHaveBeenCalled();
  });

  it('TC-M1-111 a renewal resolving after signOut stays signedOut and resolves null', async () => {
    const { auth, held } = await signedInAuth(0, [null]);
    const pending = auth.ensureToken();
    await auth.signOut();
    held[0]({ access_token: 'late', expires_in: 3600 });
    await expect(pending).resolves.toBeNull();
    expect(auth.authState()).toEqual({ user: null, state: 'signedOut' });
  });

  it('TC-M1-112 a late reply to the old renewal cannot settle the next sign-in', async () => {
    const { auth, held } = await signedInAuth(0, [null, null], ['1', '2']);
    void auth.ensureToken();
    await auth.signOut();
    const signing = auth.signIn();
    held[0]({ access_token: 'old', expires_in: 3600 });
    held[1]({ access_token: 'new', expires_in: 3600 });
    await expect(signing).resolves.toMatchObject({ sub: '2' });
    expect(await auth.ensureToken()).toBe('new');
  });
});
