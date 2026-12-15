# Google Sign-In and Drive: setup, isolation design, verification

Supersedes Phase-1-Setup.md §1 step 5 (the client ID is no longer committed in `src/config.ts`).

## A. One-time developer setup (app owner only; users never do this)

1. Google Cloud project (name it **Paisa Route**). Enable **Google Drive API**.
2. Google Auth Platform › **Branding**: app name, support email, developer contact email, authorised domain `jojogeorge3344.github.io`, home page `https://jojogeorge3344.github.io/Paisa-Route/`, privacy policy `https://jojogeorge3344.github.io/Paisa-Route/privacy.html`.
3. **Audience**: External. **Data access** scopes, exactly: `openid`, `email`, `profile`, `https://www.googleapis.com/auth/drive.file`.
4. **Clients › Create › Web application**. Authorised JavaScript origins: `https://jojogeorge3344.github.io` and (dev only) `http://localhost:5173`. No redirect URI, no client secret is used.
5. Give the Client ID to the build:
   - Production: GitHub repo › Settings › Secrets and variables › Actions › **Variables** › `GOOGLE_CLIENT_ID`. The Pages workflow passes it as `VITE_GOOGLE_CLIENT_ID`. The ID is public, so a variable (not a secret) is right.
   - Development: copy `.env.example` to `.env.local` and fill `VITE_GOOGLE_CLIENT_ID`.
   - `vite build` fails if it is empty, so a placeholder can never ship.
6. Publishing status: while **Testing**, only listed test users (max 100) can sign in; refresh tokens do not matter here (GIS token flow). To open to everyone, set **In production**.

### Verification requirements

`drive.file` is listed by Google as a **non-sensitive** scope, and `openid/email/profile` are basic. Apps using only non-sensitive scopes do not need scope verification, but moving to production does not by itself guarantee no warnings: Google may still ask for **brand verification** (app name/logo/home page/privacy policy on a domain you own). The home page is on `github.io`, a domain you cannot prove ownership of; if the Console's Verification Center asks for it, a custom domain is needed. **Check the Verification Center after publishing and record the result here.** This was not checked (no Google Cloud access from the build environment).

## B. How users sign in (no setup)

Open the app › **Sign in with Google** › choose any Google account › read the notice (it explains the "Paisa Route" folder), tap Continue, then allow the Drive permission on Google's screen. The same button creates a new account. **Sign out** returns to the login page; signing in with another account then works the same way.

## C. Multi-user isolation design

- Identity key = OIDC `sub` from Google's userinfo for the token just issued (`src/auth/google.ts`). Email is display-only and never a key. A reply without `sub` is rejected.
- The Drive access token is held in module memory only (never localStorage/sessionStorage/IndexedDB/URL/logs) and dropped on sign-out, 401 and wrong-account renewal. The ID token is not used.
- Data lives in a "Paisa Route" folder in the signed-in account's own My Drive. With `drive.file` the app sees only files and folders it created, so Google itself scopes access to that account. There is no shared storage area.
- Local cache: one IndexedDB `paisaflow-<sub>` per account (ADR-007); in-memory copies are cleared on sign-out/switch (`local.close`). A silent renewal that returns a different `sub` is discarded and shows the wrong-account prompt; it never syncs into the other account.
- Accepted trade-off (ADR-007): sign-out keeps the signed-out account's IndexedDB so unsynced edits are not lost and offline reopen works. On a shared computer that data stays on disk under that user's browser profile until that account uses Settings › Delete my data. Not changed here because deleting on sign-out can destroy unsynced edits.

## D. Errors and fixes

| Message shown | Cause | Fix |
|---|---|---|
| Sign-in is not configured in this build | `VITE_GOOGLE_CLIENT_ID` empty at build | Set the variable, rebuild |
| Google rejected this app's sign-in settings (invalid_client / origin_mismatch / …) | Wrong Client ID or the page origin is not an authorised JavaScript origin | Fix the ID or add the origin in Clients; wait a few minutes |
| Google sign-in failed (code) | Other OAuth error | Use the code in Google's docs |
| Sign-in was cancelled | User closed the pop-up or denied | Try again |
| Allow pop-ups… | Browser blocked the pop-up | Allow pop-ups for the site |
| needs its own folder in your Google Drive | Drive permission box left unticked | Sign in again, allow |
| "Access blocked: app has not completed verification" / not a test user | App in Testing | Add the account as a test user or publish |
| Wrong-account prompt | Silent renewal returned another Google account | Sign in with the original account |

## E. Real-Google-account verification (manual; automated tests only fake Google)

Run on the deployed URL with two different Google accounts A and B (use test accounts; never share credentials):

1. Sign in as A, finish onboarding, add entry "A-1". Wait for "Saved to Google Drive".
2. At <https://drive.google.com/drive/u/0/settings> › My Drive shows a "Paisa Route" folder for A (and not for B).
3. Sign out. Sign in as B in the same browser. Expect onboarding (B is new), and no "A-1" anywhere. Add "B-1".
4. Sign out, sign in as A: only "A-1". Open the app in a private window as A: "A-1" restored from Drive, no "B-1".
5. In A's Google Account › Security › third-party access, remove Paisa Route; reload and sync: expect the sign-in/token prompt, not a crash.
6. Cancel the account chooser: "Sign-in was cancelled."

Status: **not yet performed** (needs the owner's Client ID and accounts).
