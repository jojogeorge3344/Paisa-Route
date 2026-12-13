# ADR-005: Ship as a PWA, packaged for Google Play as a Trusted Web Activity

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | System |
| Sources | Design Plan G7, §3, §12, §16 |

## Context

The product must be on Google Play (G7) and still run in any browser. Google blocks OAuth sign-in inside plain Android WebViews. A native rewrite would duplicate the whole app.

## Decision

Make the web app an installable **PWA** (`manifest.webmanifest` with name, short_name, 192/512 px icons, `display: standalone`, `theme_color #1240E0`; service worker `sw.js` caching app files). Package it with **Bubblewrap** or **PWABuilder** as a **Trusted Web Activity** (`.aab`), which runs the site in Chrome. Prove ownership with Digital Asset Links using Play App Signing's SHA-256 fingerprint.

## Consequences

- One code base for web and Android; Google sign-in works in the TWA.
- Requires `privacy.html` and `delete-account.html` public pages, a Data safety form, a financial features declaration, 18+ audience, and a closed test with 12+ testers for 14 days on new personal accounts (DP §12.2).
- iOS App Store is out of scope; iPhone users use Safari.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Capacitor / Cordova WebView | Google sign-in is blocked in WebViews; needs native plugins. |
| Native Android app | Duplicates all screens and logic. |
