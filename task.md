# Google OAuth and multi-user Drive: task list

- [x] Phase 1-3 audit, spec (Docs/Setup/Google-Auth.md). Existing: GIS token client, in-memory token, per-sub IndexedDB, appDataFolder sync, scopes already minimal.
- [x] Remove placeholder Client ID; read `VITE_GOOGLE_CLIENT_ID`; `vite build` fails when empty; clear CONFIG_MISSING error
- [x] Stop reporting invalid client / origin / unknown OAuth errors as "cancelled" (CONFIG_INVALID, OAUTH_ERROR)
- [x] Reject userinfo without `sub`
- [x] Pages workflow passes `vars.GOOGLE_CLIENT_ID`
- [x] Unit tests: error mapping, missing config, no-sub, account switch (existing tests already cover wrong-account renewal, sign-out, per-sub DB isolation, Drive 401/403/404, create/read/update/delete)
- [x] Docs: setup, isolation design, errors, manual test
- [ ] **Owner:** create the Web Client ID, set repo variable `GOOGLE_CLIENT_ID`, check Verification Center
- [ ] **Owner:** push/merge, confirm Pages deploy is green
- [ ] **Owner:** run the real two-account test (Google-Auth.md §E) on the deployed site
