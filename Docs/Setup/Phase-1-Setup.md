# Phase 1 — Setup checklist

Goal (Design Plan §16): **empty app online with Google sign-in.** Hosting: GitHub Pages (ADR-021).

App URL: `https://jojogeorge3344.github.io/Paisa-Route/`

## 1. Google Cloud (one time, in the browser)

1. Open <https://console.cloud.google.com> and create a project named **PaisaFlow**.
2. **APIs & Services › Library** → enable **Google Drive API**.
3. **OAuth consent screen** (Google Auth Platform › Branding / Audience / Data access):
   - User type **External**. App name `PaisaFlow`, support email, logo (optional for testing).
   - Authorised domain: `jojogeorge3344.github.io` (home page and privacy URL can be added in phase 6).
   - Scopes: `openid`, `email`, `profile`, `.../auth/drive.appdata`.
   - Publishing status stays **Testing**. Add your own Google account (and any testers, up to 100) under **Test users**.
4. **Credentials › Create credentials › OAuth client ID** → **Web application**:
   - Authorised JavaScript origins: `https://jojogeorge3344.github.io` and `http://localhost:5173`.
   - No redirect URI (the GIS pop-up token flow does not use one).
5. Give the **Client ID** to the build as `VITE_GOOGLE_CLIENT_ID` (see Google-Auth.md). It is public by design; there is no client secret.
6. Risk R1: check whether `drive.appdata` needs **verification** for production, and start it early.

## 2. GitHub Pages

1. Repo **Settings › Pages** → Source **GitHub Actions** (ADR-024).
   (or: `gh api -X PUT repos/jojogeorge3344/Paisa-Route/pages -f build_type=workflow`)
2. Push to `main`. The *Deploy to GitHub Pages* workflow type-checks, tests, builds `dist/` and publishes it. Then open the app URL.

## 3. Run locally

Needs Node 24. Vite serves on port **5173** (that origin is registered in step 1.4):

```sh
npm install
npm run dev          # http://localhost:5173/
npm run check        # TypeScript + Svelte type check
npm test             # Vitest unit tests
npm run e2e          # Playwright (first time: npx playwright install chromium)
npm run build        # production build in dist/
```

Backend (optional, ADR-023): `cd backend; python -m venv .venv; .venv\Scripts\pip install -r requirements-dev.txt; .venv\Scripts\python -m pytest`.

## 4. Done when

- [ ] App URL loads the login page; the browser console shows no CSP errors.
- [ ] "Sign in with Google" opens Google's account chooser.
- [ ] Consent screen lists the Drive app-data permission; after allowing it, the page shows "Signed in with Google" and your email.
- [ ] Unticking the Drive permission shows "PaisaFlow needs its own folder in your Google Drive…".
- [ ] Closing the chooser shows "Sign-in was cancelled."
- [ ] Sign out returns to the login page.

## Not in phase 1

Session survives reload (phase 2, IndexedDB + boot pointer), Drive sync and token renewal (phase 3), onboarding (phase 4), service worker and manifest (phase 5), language and theme switch (M7 i18n).
