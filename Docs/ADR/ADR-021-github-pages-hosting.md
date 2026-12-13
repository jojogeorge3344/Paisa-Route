# ADR-021: Host on GitHub Pages from the public repository

| Field | Value |
|---|---|
| Status | Accepted; amended by ADR-024 (Pages publishes the Vite `dist/` build via GitHub Actions) |
| Date | 13 December 2026 |
| Scope | System |
| Supersedes | ADR-004 (hosting choice only) |
| Sources | Design Plan §11, §18.2, Q2; owner decision at phase 1 |

## Context

ADR-004 chose Vercel or Netlify from a private repository. The repository `jojogeorge3344/Paisa-Route` is **public**, and the owner chose to deploy with GitHub. GitHub Pages is free for public repositories.

## Decision

Deploy with **GitHub Pages**, source **branch `main`, folder `/` (root)**. `.nojekyll` at the root turns off Jekyll so `.well-known/` and other files are served as-is. The site URL is `https://jojogeorge3344.github.io/Paisa-Route/`, so all app paths are **relative**.

## Consequences

- ₹0 hosting, HTTPS by default, every push to `main` deploys.
- **No custom HTTP headers.** The CSP from M7-LLD §9.2 is set in a `<meta http-equiv>` tag in `index.html`. `frame-ancestors` only works as a header, so it is dropped (clickjacking protection is lost until a host with headers is used).
- The whole repository is served, including `Docs/` and `Design/`. They are public in the repo anyway.
- Google Cloud **Authorised JavaScript origins**: `https://jojogeorge3344.github.io` and `http://localhost:5173`.
- **Android (phase 7) is blocked on this host as is:** `assetlinks.json` must be at the domain root, which a project site (`/Paisa-Route/`) cannot provide. Before phase 7, add a custom domain to Pages, or move to Vercel/Netlify (ADR-004). DP Q2 stays open.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Vercel / Netlify (ADR-004) | Owner chose GitHub; remains the fallback when headers or a root domain are needed |
| GitHub Actions Pages workflow (publish only app files) | Extra workflow for no gain until there is a build step |
