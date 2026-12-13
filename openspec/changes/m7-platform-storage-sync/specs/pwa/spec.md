# Spec Delta: pwa

## Purpose

Makes PaisaFlow installable and able to open offline from the GitHub Pages project site, under a strict Content Security Policy.

## ADDED Requirements

### Requirement: Web manifest
The app SHALL serve `manifest.webmanifest` with name "PaisaFlow", `display` `standalone`, `theme_color` `#1240E0`, `background_color` `#F3F5FA`, relative `start_url` `./#dashboard` and `scope` `./`, and icons 192, 512 and maskable 512 served as `image/png`. (DP §11, ADR-005, ADR-021, D-07, D-11)

#### Scenario: Manifest fields
- **WHEN** the manifest is fetched
- **THEN** it has the name, display, colours, start URL and scope above

#### Scenario: Icons served
- **WHEN** each manifest icon is fetched relative to the manifest
- **THEN** it returns 200 with content type `image/png`

### Requirement: Service worker
`sw.js` SHALL use cache `paisaflow-<version>`, precache the shell, icons and manifest, runtime-cache same-origin GETs, serve the cached `index.html` for navigations, delete old caches on activate, and never handle cross-origin requests. It SHALL be registered only in production builds. (DP §11–§12, ADR-005, D-08; TC-M7-205; QA TC-M7-P06)

#### Scenario: Worker served
- **WHEN** `./sw.js` is fetched
- **THEN** it is served with status 200

#### Scenario: Google calls never cached
- **WHEN** a request to `googleapis.com` passes the worker
- **THEN** the worker does not respond to it and nothing is cached

### Requirement: Content Security Policy
`index.html` SHALL keep the CSP meta of M7-LLD §9.2 without `frame-ancestors` (ADR-021): `script-src` only `'self'` and `https://accounts.google.com/gsi/client`, `object-src 'none'`, no inline scripts and no CDN. The built `dist/` SHALL contain no CDN URLs and no test secrets. (NFR-04 Adapted, ADR-020, ADR-021; TC-M7-207; QA TC-M7-N11)

#### Scenario: CSP meta (TC-M7-N11)
- **WHEN** the page's CSP meta is read
- **THEN** `script-src` allows only self and `https://accounts.google.com/gsi/client`, and `object-src` is `'none'`

#### Scenario: Build has no CDN
- **WHEN** `dist/` is searched after build
- **THEN** it contains no `demo1234`, `cdn.`, `unpkg` or `jsdelivr`
