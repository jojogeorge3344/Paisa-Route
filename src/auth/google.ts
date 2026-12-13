// M1 auth: Google Identity Services token client (M1-LLD §3.1, ADR-006).
// The access token lives in this module's memory only: never localStorage, cookies or IndexedDB.
// shortcut: minimal ensureToken/invalidateToken for M7 sync (D-12); renewInteractive
// arrives with M1 plan Task 4.
import { GOOGLE_CLIENT_ID, SCOPES, DRIVE_SCOPE } from '../config.ts';
import type { TokenResponse } from './gis.d.ts';

export type AuthErrorCode = 'CANCELLED' | 'POPUP_BLOCKED' | 'OFFLINE' | 'NO_DRIVE_SCOPE' | 'NETWORK' | 'GIS_LOAD' | 'WRONG_ACCOUNT';
export type AuthStateName = 'signedOut' | 'ready' | 'needsTap';
type AuthSnapshot = { user: User | null; state: AuthStateName; error?: 'WRONG_ACCOUNT' };
export interface User { sub: string; email: string; name: string; picture?: string }

const USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GIS_ERRORS: Record<string, AuthErrorCode> = { popup_closed: 'CANCELLED', access_denied: 'CANCELLED', popup_failed_to_open: 'POPUP_BLOCKED' };

let pending: ((resp: TokenResponse) => void) | null = null;
let token: string | null = null;
let expiresAt = 0;
let user: User | null = null;
let state: AuthStateName = 'signedOut';
let error: 'WRONG_ACCOUNT' | undefined;
const listeners = new Set<(s: AuthSnapshot) => void>();

const fail = (code: AuthErrorCode) => Object.assign(new Error(code), { code });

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
// requestAccessToken runs synchronously, so a tap keeps its user gesture.
function request(opts: { prompt?: string; login_hint?: string }) {
  return new Promise<TokenResponse>((resolve) => {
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

// Call only from the button's click handler, so the pop-up is allowed.
export async function signIn(): Promise<User> {
  if (!navigator.onLine) throw fail('OFFLINE');
  const resp = await request({ prompt: 'select_account' });
  if (resp.error) throw fail(GIS_ERRORS[resp.error] || 'CANCELLED');
  if (!google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) throw fail('NO_DRIVE_SCOPE');

  let info;
  try {
    const res = await fetch(USERINFO, { headers: { Authorization: `Bearer ${resp.access_token}` } });
    if (!res.ok) throw new Error(String(res.status));
    info = await res.json();
  } catch {
    throw fail('NETWORK');
  }
  token = resp.access_token!;
  expiresAt = Date.now() + resp.expires_in! * 1000;
  user = { sub: info.sub, email: info.email, name: info.name, picture: info.picture };
  setState('ready');
  return user;
}

// Resolves a usable access token or null (never rejects); sync maps null to state 'token'.
// shortcut: no login_hint/sub check/needsTap; M1 plan Task 4 replaces
export async function ensureToken({ interactive = false }: { interactive?: boolean } = {}): Promise<string | null> {
  if (token && expiresAt - Date.now() >= 60_000) return token;
  if (pending) return null; // a sign-in pop-up is open: never share its callback
  try {
    if (!gisLoaded()) await initAuth();
    const resp = await request({ prompt: '' });
    if (resp.error || !resp.access_token || !google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) return null;
    token = resp.access_token;
    expiresAt = Date.now() + (resp.expires_in ?? 0) * 1000;
    return token;
  } catch {
    return null;
  }
}

// Drive answered 401: drop the cached token so the next ensureToken() asks GIS again.
export function invalidateToken() {
  token = null;
  expiresAt = 0;
}

export function authState() {
  return { user, state };
}

export function signOut() {
  invalidateToken();
  user = null;
  setState('signedOut');
}

// M6 Delete my data only (M1-LLD §3.1): revoke the grant at Google, then forget the token. Never rejects.
export function revoke(): Promise<void> {
  const tok = token;
  invalidateToken();
  if (!tok || !window.google?.accounts?.oauth2?.revoke) return Promise.resolve();
  return new Promise((resolve) => { try { google.accounts.oauth2.revoke(tok, () => resolve()); } catch { resolve(); } });
}
