# ADR-003: Vanilla JavaScript SPA with hash routing, reusing the mockup UI

| Field | Value |
|---|---|
| Status | Superseded by ADR-024 (14 December 2026) |
| Date | 13 December 2026 |
| Scope | System (all modules) |
| Sources | Design Plan §3, §9, §10; FRD §1.3, §1.4; Design/PaisaFlow-mockup.html |

## Context

A reviewed, working mockup already exists as a single HTML file in plain HTML, CSS and JavaScript with Chart.js, jsPDF + AutoTable and ExcelJS. The design system (colours, type, components) is defined in it and must be kept unchanged (DP §9).

## Decision

Build the app as a **single-page app in vanilla JavaScript** using ES modules, optionally bundled with **Vite**. Split the mockup into the file layout in DP §10 (`main.js`, `auth/`, `store/`, `domain/`, `export/`, `i18n/`, `ui/`, `views/`). Route with the URL hash (`#dashboard`, `#budget`, `#tracker`, `#reports`, `#settings/<page>`). Bundle third-party libraries locally (preferred by the CSP, ADR-020).

## Consequences

- Fastest path from mockup to product; no framework learning or migration.
- Hash routing works on any static host without rewrite rules.
- Rendering and state management are hand-written; keep views thin and domain functions pure so they are unit-testable.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| React / Vue / Svelte rewrite | Rewrites a reviewed UI; adds build and runtime weight with no requirement that needs it. |
| Multi-page app | Login and onboarding pages (`login.html`, `welcome.html`) can stay separate, but the main app needs instant re-render on language/theme change (LNG-02). |
