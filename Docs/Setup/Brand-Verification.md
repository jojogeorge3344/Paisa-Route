# Google OAuth brand verification: public pages and domain

## URLs for the consent screen (Google Auth Platform › Branding)

| Field | Value |
|---|---|
| Application home page | `https://jojogeorge3344.github.io/Paisa-Route/` |
| Privacy policy link | `https://jojogeorge3344.github.io/Paisa-Route/privacy.html` |
| Terms of service link | `https://jojogeorge3344.github.io/Paisa-Route/terms.html` |
| Authorised JavaScript origins (Clients) | `https://jojogeorge3344.github.io`, and for dev only `http://localhost:5173` |
| Authorised domain | see below |

Client ID wiring and one-time setup: [Google-Auth.md](Google-Auth.md).

## What Google checks
Home page must be public, describe the app, not sit behind a login, and link to the privacy policy. The privacy policy must be on the same domain as the home page and describe the Google data used. The root URL serves a static description (in `index.html`, visible without JavaScript) that the app replaces on start-up, plus links to the policy and terms. The app uses only non-sensitive scopes (`openid`, `email`, `profile`, `drive.appdata`), so no sensitive-scope review or security assessment is expected; brand verification (app name, logo, home page, privacy policy) can still be requested before the consent screen drops the "unverified" wording. Confirm in the Verification Center.

## Is github.io accepted? Unresolved
Google asks for the top private domain of your home page and privacy URLs as an *authorised domain* and for proof that you own it in Search Console. `github.io` is on the Public Suffix List, so `jojogeorge3344.github.io` is itself the registrable name, and you do not control `github.io`. I found one developer report of "Domain not found" for a verified `*.github.io` page ([Google forum](https://discuss.google.dev/t/google-oauth-domain-not-found-for-verified-github-pages-domain/404025)) with no official answer, and Google's own docs ([brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)) do not mention github.io. It is **not known** whether it will be accepted. Try it: add `jojogeorge3344.github.io` as authorised domain and verify the URL-prefix property in Search Console with the HTML file method. If Google rejects it, use a custom domain.

## Custom domain steps (not applied; hosting is unchanged)
1. Buy a domain (e.g. `paisaroute.example`).
2. Repo Settings › Pages › Custom domain: enter it (or add `public/CNAME` containing it). Add the DNS records GitHub lists (A/AAAA for an apex, or a CNAME to `jojogeorge3344.github.io` for `www`). Tick Enforce HTTPS.
3. Verify the domain in Search Console (DNS TXT record), using the same Google account that owns the Cloud project.
4. Update: Authorised JavaScript origins (add the new origin), Branding URLs and authorised domain, `base` stays `./` so no build change, the sw scope follows the new origin automatically. Existing users on the old URL have a separate local copy and sign in again (Drive data restores).
5. Resubmit brand verification.

## Unresolved items
- Contact is a public GitHub issues page; there is no private contact email. Google may require a monitored support email (the Branding page already asks for one separately).
- Whether github.io is accepted (above).
- Logo for the consent screen is not yet prepared (`public/icons/icon-512.png` could be used).
