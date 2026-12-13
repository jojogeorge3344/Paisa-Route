// M1 auth — Google Identity Services token client (M1-LLD §3.1, ADR-006).
// The access token lives in this module's memory only: never localStorage, cookies or IndexedDB.
// shortcut: phase 1 has initAuth/signIn/signOut only; ensureToken, renewInteractive, invalidateToken
// and revoke arrive with Drive sync in phase 3.
import { GOOGLE_CLIENT_ID, SCOPES, DRIVE_SCOPE } from '../config.js';

const USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GIS_ERRORS = { popup_closed: 'CANCELLED', access_denied: 'CANCELLED', popup_failed_to_open: 'POPUP_BLOCKED' };

let client = null;
let pending = null;
let token = null;
let expiresAt = 0;
let user = null;

const fail = (code) => Object.assign(new Error(code), { code });

function settle(resp) {
  const done = pending;
  pending = null;
  done?.(resp);
}

function waitForGis(timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function poll() {
      if (window.google?.accounts?.oauth2) return resolve();
      if (Date.now() - start > timeoutMs) return reject(fail('GIS_LOAD'));
      setTimeout(poll, 100);
    })();
  });
}

export async function initAuth() {
  await waitForGis();
  client = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: SCOPES,
    prompt: 'select_account',
    callback: settle,
    error_callback: (e) => settle({ error: e.type }),
  });
}

function request(opts) {
  return new Promise((resolve) => {
    pending = resolve;
    client.requestAccessToken(opts);
  });
}

// Call only from the button's click handler, so the pop-up is allowed.
export async function signIn() {
  if (!navigator.onLine) throw fail('OFFLINE');
  const resp = await request({ prompt: 'select_account' });
  if (resp.error) throw fail(GIS_ERRORS[resp.error] || 'CANCELLED');
  if (!google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) throw fail('NO_DRIVE_SCOPE');

  let info;
  try {
    const res = await fetch(USERINFO, { headers: { Authorization: `Bearer ${resp.access_token}` } });
    if (!res.ok) throw new Error(res.status);
    info = await res.json();
  } catch {
    throw fail('NETWORK');
  }
  token = resp.access_token;
  expiresAt = Date.now() + resp.expires_in * 1000;
  user = { sub: info.sub, email: info.email, name: info.name, picture: info.picture };
  return user;
}

export function authState() {
  return { user, state: user ? 'ready' : 'signedOut' };
}

export function signOut() {
  token = null;
  expiresAt = 0;
  user = null;
}
