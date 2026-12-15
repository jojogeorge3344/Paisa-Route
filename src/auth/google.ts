// M1 auth: Google Identity Services token client (M1-LLD §3.1, ADR-006).
// The access token lives in this module's memory only: never localStorage, cookies or IndexedDB.
import { GOOGLE_CLIENT_ID, SCOPES, DRIVE_SCOPE } from '../config.ts';
import type { TokenResponse } from './gis.d.ts';
import * as local from '../store/local.ts';
import * as sync from '../store/sync.ts';

export type AuthErrorCode = 'CANCELLED' | 'POPUP_BLOCKED' | 'OFFLINE' | 'NO_DRIVE_SCOPE' | 'NETWORK' | 'GIS_LOAD' | 'WRONG_ACCOUNT' | 'CONFIG_MISSING' | 'CONFIG_INVALID' | 'OAUTH_ERROR';
export type AuthStateName = 'signedOut' | 'ready' | 'needsTap';
type AuthSnapshot = { user: User | null; state: AuthStateName; error?: 'WRONG_ACCOUNT' };
export interface User { sub: string; email: string; name: string; picture?: string }

const USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';
// Only a user action is "cancelled"; a bad client or origin must never look like one.
const GIS_ERRORS: Record<string, AuthErrorCode> = {
  popup_closed: 'CANCELLED', access_denied: 'CANCELLED', popup_failed_to_open: 'POPUP_BLOCKED',
  invalid_client: 'CONFIG_INVALID', unauthorized_client: 'CONFIG_INVALID', invalid_request: 'CONFIG_INVALID',
  redirect_uri_mismatch: 'CONFIG_INVALID', origin_mismatch: 'CONFIG_INVALID',
};

let pending: ((resp: TokenResponse | null) => void) | null = null;
let generation = 0; // bumped when a newer request (or sign-out) supersedes the one in flight
let signInGeneration = -1;
let renewal: Promise<string | null> | null = null;
let token: string | null = null;
let expiresAt = 0;
let user: User | null = null;
let state: AuthStateName = 'signedOut';
let error: 'WRONG_ACCOUNT' | undefined;
const listeners = new Set<(s: AuthSnapshot) => void>();

const fail = (code: AuthErrorCode, detail?: string) => Object.assign(new Error(code), { code, detail });

const snapshot = (): AuthSnapshot => ({ user, state, ...(error ? { error } : {}) });

// The wrong-account error stays until the next 'ready' or 'signedOut'.
function setState(next: AuthStateName, err?: 'WRONG_ACCOUNT') {
  state = next;
  error = next === 'needsTap' ? err ?? error : undefined;
  for (const fn of [...listeners]) fn(snapshot());
}

// Tells a new subscriber the current state at once, so a view mounted late still shows it.
export function onAuthState(fn: (s: AuthSnapshot) => void): () => void {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

function waitForGis(timeoutMs = 10000) {
  return new Promise<void>((resolve, reject) => {
    const start = Date.now();
    (function poll() {
      if (window.google?.accounts?.oauth2) return resolve();
      if (Date.now() - start > timeoutMs) return reject(fail('GIS_LOAD'));
      setTimeout(poll, 100);
    })();
  });
}

const gisLoaded = () => !!window.google?.accounts?.oauth2;

export const initAuth = () => waitForGis();

// One token client per request: a late reply to an old request can never settle a newer one.
// requestAccessToken runs synchronously, so a tap keeps its user gesture. null = superseded.
function request(opts: { prompt?: string; login_hint?: string }) {
  return new Promise<TokenResponse | null>((resolve) => {
    pending = resolve;
    const done = (resp: TokenResponse) => {
      if (pending === resolve) pending = null;
      resolve(resp);
    };
    google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPES,
      prompt: 'select_account',
      callback: done,
      error_callback: (e) => done({ error: e.type }),
    }).requestAccessToken(opts);
  });
}

// The old caller gets no token; its result stores nothing and changes no state.
function supersede() {
  generation++;
  pending?.(null);
  pending = null;
  renewal = null;
}

const hasDrive = (resp: TokenResponse) => google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE);

async function userinfo(accessToken: string) {
  const res = await fetch(USERINFO, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function setToken(resp: TokenResponse) {
  token = resp.access_token!;
  expiresAt = Date.now() + (resp.expires_in ?? 0) * 1000;
}

// Call only from the button's click handler, so the pop-up is allowed.
export async function signIn(): Promise<User> {
  if (!GOOGLE_CLIENT_ID) throw fail('CONFIG_MISSING');
  if (!navigator.onLine) throw fail('OFFLINE');
  supersede();
  const gen = (signInGeneration = generation);
  try {
    const resp = await request({ prompt: 'select_account' });
    if (!resp) throw fail('CANCELLED');
    if (resp.error) {
      const code = GIS_ERRORS[resp.error] || 'OAUTH_ERROR';
      throw fail(code, code === 'CANCELLED' || code === 'POPUP_BLOCKED' ? undefined : resp.error); // Google's error code carries no token
    }
    if (!hasDrive(resp)) throw fail('NO_DRIVE_SCOPE');
    const info = await userinfo(resp.access_token!).catch(() => { throw fail('NETWORK'); });
    if (gen !== generation) throw fail('CANCELLED');
    if (!info.sub) throw fail('OAUTH_ERROR', 'no_sub'); // the account key is the verified sub, never the email
    setToken(resp);
    user = { sub: info.sub, email: info.email, name: info.name, picture: info.picture };
    setState('ready');
    return user;
  } finally {
    if (signInGeneration === gen) signInGeneration = -1;
  }
}

const needsTap = () => { setState('needsTap'); return null; };

// A renewed token is kept only if it belongs to the account of this session (or of the boot sub).
async function acceptRenewal(reply: Promise<TokenResponse | null>, gen: number): Promise<string | null> {
  const resp = await reply;
  if (!resp || gen !== generation) return null;
  if (resp.error || !resp.access_token || !hasDrive(resp)) return needsTap();
  const info = await userinfo(resp.access_token);
  if (gen !== generation) return null;
  const expected = user?.sub ?? local.getBoot().sub;
  if (!expected) return null;
  if (info.sub !== expected) {
    invalidateToken();
    setState('needsTap', 'WRONG_ACCOUNT');
    return null;
  }
  setToken(resp);
  setState('ready');
  return token;
}

// Concurrent callers share one renewal; it never rejects.
function renew(): Promise<string | null> {
  const gen = generation;
  const run = (async () => {
    try {
      if (!gisLoaded()) await initAuth();
      if (gen !== generation) return null;
      return await acceptRenewal(request({ prompt: '', login_hint: user?.email ?? local.getMeta()?.profile?.email }), gen);
    } catch {
      return gen === generation ? needsTap() : null;
    }
  })();
  renewal = run;
  void run.then(() => { if (renewal === run) renewal = null; });
  return run;
}

// Resolves a usable access token or null (never rejects); sync maps null to state 'token'.
export function ensureToken({ interactive = false }: { interactive?: boolean } = {}): Promise<string | null> {
  if (interactive) return renewInteractive();
  if (token && expiresAt - Date.now() >= 60_000) return Promise.resolve(token);
  if (renewal) return renewal;
  if (signInGeneration === generation) return Promise.resolve(null); // a sign-in pop-up is open: leave it alone
  return renew();
}

// From a tap: no await before the pop-up request. Before Google has loaded there is nothing to open.
export function renewInteractive(): Promise<string | null> {
  if (!gisLoaded()) return Promise.resolve(null);
  supersede();
  return renew();
}

// Drive answered 401: drop the cached token so the next ensureToken() asks GIS again.
export function invalidateToken() {
  token = null;
  expiresAt = 0;
}

export function authState() {
  return { user, state };
}

// WF-07: a last upload (at most 3 s), then forget the session. The database is kept (ADR-007); no revoke.
export async function signOut(): Promise<void> {
  if (token && expiresAt - Date.now() >= 60_000) { // never open a renewal just to flush
    try {
      if ((await local.outboxFiles()).length) await Promise.race([sync.now(), new Promise((r) => setTimeout(r, 3000))]);
    } catch { /* the outbox stays in the database and uploads at the next sign-in */ }
  }
  void sync.stop(); // not awaited: it may be the hung upload
  supersede();
  invalidateToken();
  user = null;
  setState('signedOut');
  local.clearBootSub();
  local.close();
  location.hash = '';
}

// M6 Delete my data only (M1-LLD §3.1): revoke the grant at Google, then forget the token. Never rejects.
export function revoke(): Promise<void> {
  const tok = token;
  invalidateToken();
  if (!tok || !window.google?.accounts?.oauth2?.revoke) return Promise.resolve();
  return new Promise((resolve) => { try { google.accounts.oauth2.revoke(tok, () => resolve()); } catch { resolve(); } });
}
