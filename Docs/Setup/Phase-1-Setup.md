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
5. Copy the **Client ID** into `src/config.js` → `GOOGLE_CLIENT_ID`. It is public by design; commit it. There is no client secret.
6. Risk R1: check whether `drive.appdata` needs **verification** for production, and start it early.

## 2. GitHub Pages

1. Repo **Settings › Pages** → Source **Deploy from a branch**, branch `main`, folder `/ (root)`.
   (or: `gh api -X POST repos/jojogeorge3344/Paisa-Route/pages -f "source[branch]=main" -f "source[path]=/"`)
2. Wait for the deployment (Actions tab › *pages build and deployment*), then open the app URL.

## 3. Run locally

Any static server on port **5173** (that origin is registered in step 1.4):

```sh
python -m http.server 5173
# then open http://localhost:5173/
```

Opening `index.html` as a `file://` URL does not work: ES modules and Google sign-in need an `http(s)` origin.

## 4. Done when

- [ ] App URL loads the login page; the browser console shows no CSP errors.
- [ ] "Sign in with Google" opens Google's account chooser.
- [ ] Consent screen lists the Drive app-data permission; after allowing it, the page shows "Signed in with Google" and your email.
- [ ] Unticking the Drive permission shows "PaisaFlow needs its own folder in your Google Drive…".
- [ ] Closing the chooser shows "Sign-in was cancelled."
- [ ] Sign out returns to the login page.

## Not in phase 1

Session survives reload (phase 2, IndexedDB + boot pointer), Drive sync and token renewal (phase 3), onboarding (phase 4), service worker and manifest (phase 5), language and theme switch (M7 i18n).
