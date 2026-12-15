# ADR-006: Google Identity Services token client, access token in memory only, no refresh token, silent renewal with a "Tap to back up" fallback

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M1 Authentication & Onboarding (`auth/google.ts`); used by M7 `store/sync.ts` and M6 Delete my data |
| Sources | DP §4.1–§4.3, §6.6, §13.2, R2; BRD AUTH-01, AUTH-02, AUTH-04, AUTH-05; FRD §4.1, WF-02, WF-07; NFR-04 |

## Context

- The BRD/FRD sign in through Supabase `signInWithOAuth`. ADR-001 removes the server, so there is no back end that could hold a client secret or a refresh token.
- The app needs two things from Google: who the user is (`sub`, email, name, photo) and a short-lived token for the Drive "Paisa Route" folder (DP §4.1).
- Sign-in must use Google's own account chooser; PaisaFlow never sees a password (AUTH-02).
- The user must stay "signed in" until they sign out (AUTH-05), and the app must open straight into the module without a network round trip (AUTH-04, DP §7.2).
- An access token lives about 1 hour. Browsers block pop-ups that are not opened from a user gesture.

## Decision

1. Use the **GIS OAuth 2.0 token client**: `google.accounts.oauth2.initTokenClient({ client_id, scope: "openid email profile https://www.googleapis.com/auth/drive.file", prompt: "select_account", callback, error_callback })`, then `requestAccessToken()` from the "Sign in with Google" tap.
2. After the token arrives, check that the Drive scope was granted (`google.accounts.oauth2.hasGrantedAllScopes`), then call `https://www.googleapis.com/oauth2/v3/userinfo` to get `sub`, `email`, `name`, `picture`.
3. The access token and its expiry are kept **in a module variable only**: never in localStorage, IndexedDB, cookies or logs (DP §13.2).
4. **"Signed in on this device"** means the boot pointer `localStorage['paisaflow-boot']` has a `sub` (ADR-007), not that a token exists. The app opens and works with no token.
5. `ensureToken()` returns the cached token if it has ≥ 60 s left. Otherwise it calls `requestAccessToken({ prompt: "" , login_hint: <stored email> })` (silent renewal). If that fails (pop-up blocked, no gesture, `interaction_required`) it resolves `null` and sets the state `needsTap`. Sync then shows **"Tap to back up to Google Drive"** (DP §6.6). Tapping it runs the same request inside the gesture.
6. Every renewed token is checked with userinfo: if its `sub` differs from the signed-in `sub`, the token is thrown away and the banner stays (wrong account chosen in the pop-up).
7. A Drive `401`/`403` makes M7 call `invalidateToken()`; the next sync goes through step 5.
8. **Sign out** clears the in-memory token and the session pointer and returns to S1. It does **not** call `revoke`, so the next sign-in does not show the consent screen again. `revoke(token)` is exported for M6 *Delete my data* (DP §13.3).

## Consequences

- No secret and no refresh token exist anywhere; a stolen device database contains no credential.
- The app is usable offline and after token expiry; only backup waits for a token.
- On some browsers, backup needs one tap per hour of use. This is the accepted cost of having no server (DP R2).
- One extra userinfo call per renewal (small, and it protects against writing to the wrong Drive).
- `login_hint` steers silent renewal to the right account; its exact GIS parameter name must be confirmed at build time.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Supabase `signInWithOAuth` (BRD/FRD) | Needs the hosted back end removed by ADR-001. |
| Authorization-code flow with refresh token | Needs a server to hold the client secret; no server exists. |
| Store the access token in localStorage to survive reloads | Violates DP §13.2; any injected script could read it. The token is cheap to renew. |
| GIS "Sign in with Google" ID-token button only | Gives identity but no Drive access token; a second consent step would still be needed. |
| Revoke on every sign-out | Forces the consent screen on every sign-in and breaks silent renewal; kept for *Delete my data* only. |
