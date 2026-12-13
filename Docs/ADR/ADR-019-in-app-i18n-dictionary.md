# ADR-019: In-app i18n dictionary keyed by English text, instant re-render, Intl for dates

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M7 Platform (all screens) |
| Sources | BRD LNG-01…03, AUTH-03; FRD §1.2, §9.6; DP G8, §5.3 `prefs.lang`; Design/PaisaFlow-mockup.html (`LANGS`, `DICT`/`R` rows, `tr`, `translateDOM`, `data-nt`, `names`) |

## Context

- Six languages (ml, en, hi, kn, ta, de); switching must change the whole app at once, incl. messages, chart labels, month and weekday names, without reload (LNG-02).
- The choice must follow the user to every device (LNG-03) and also apply on the Login page before sign-in (AUTH-03).
- Brand name, email addresses and phone codes are never translated (FRD §9.6).
- The mockup already has a dictionary of rows `[en, ml, hi, kn, ta, de]`, a text-node pass `translateDOM` and the `data-nt` marker.

## Decision

1. Keep the mockup's dictionary format in `i18n/dict.ts`; the English text is the key.
2. `t(text, vars)` looks up the exact text; a missing key returns English; `{name}` placeholders are filled after lookup and never translated.
3. `translateDOM(root)` runs after each render as a fallback for static markup, matching **whole trimmed text only** (the mockup's substring regex is dropped so user text is never partly translated). Elements with `data-nt` are skipped; user text, brand, emails and phone codes are always in `data-nt`.
4. Month and weekday names and long month labels come from `Intl.DateTimeFormat` with the locale from `LANGS` (en-IN, ml-IN, hi-IN, kn-IN, ta-IN, de-DE). Money keeps the mockup's `en-IN` grouping (OP-M7-10).
5. `setLang` saves `prefs.lang` (stamped, synced) and the device boot record, sets `<html lang>`, re-renders the whole app and shows "Language changed".

## Consequences

- No library, no build step, no network for translations; works offline.
- Changing an English text changes the key: all five translations must be updated together. A unit test lists keys missing in any language.
- Composed messages need placeholders instead of string concatenation.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| i18next or similar library | Extra dependency and bundle size for a small dictionary. |
| Symbolic keys (`budget.saved`) | Large rewrite of the reviewed mockup templates. |
| Reload page on language change | Violates "instantly" (LNG-02) and loses unsaved form input. |
