# ADR-004: Static hosting on Vercel or Netlify from a private GitHub repository

| Field | Value |
|---|---|
| Status | Superseded by ADR-021 (hosting choice) |
| Date | 13 December 2026 |
| Scope | System |
| Sources | Design Plan §11, §14, §18.2, Q2 |

## Context

The app is static files only (ADR-001, ADR-003). The Android build (ADR-005) needs `/.well-known/assetlinks.json` served from the **domain root**. GitHub Pages on the free plan needs a public repo and serves project sites under a sub-path.

## Decision

Keep the code in a **private GitHub repository** and deploy with **Vercel or Netlify** (free tier, import from GitHub, deploy on every push). A custom domain is optional (≈ ₹500–1,000/year). The Google OAuth **Client ID is public by design** and lives in `src/config.ts`; there is no client secret.

## Consequences

- ₹0 hosting; HTTPS by default; `.well-known` served from root.
- Authorised JavaScript origins in Google Cloud must list the production domain and `http://localhost:5173`.
- The domain must be decided before the Android build (DP Q2).

## Alternatives considered

| Option | Why not chosen |
|---|---|
| GitHub Pages | Free plan needs a public repo; `assetlinks.json` only at root for user sites or custom domains. Acceptable fallback. |
| Own server / VPS | Running cost; nothing to run. |
