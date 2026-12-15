## Why

Users expect to see where their data lives. Today it sits in Google Drive's hidden app-data area, so Drive shows nothing and sign-in gives no explanation before Google's screen. We want a visible "Paisa Route" folder and a short message of our own before Google asks for access.

## What Changes

- Add a notice before Google's screen on every Sign in tap: what PaisaFlow will create in the user's Drive (a "Paisa Route" folder), a warning not to edit or delete its files, and Continue / Cancel. Cancel returns to the sign-in screen and opens nothing at Google.
- Ask Google for `drive.file` instead of `drive.appdata`. The app then sees only files and folders it created itself.
- Keep all data files (`paisaflow-meta.json`, `paisaflow-entries-YYYY.json`) inside a "Paisa Route" folder in My Drive; create it when missing.
- Delete my data removes the files and the folder.
- **BREAKING**: data already saved in the hidden app-data area is not read or moved. No migration (decided by the owner: the app only just launched). A user who signs in on a device with no local copy starts empty. A user whose device still has local data gets it uploaded to the new folder (all years, once).
- Delete my data deletes the whole "Paisa Route" folder, so anything the user added to it by hand is deleted too; the notice and privacy page say so.
- Update the privacy page, terms, setup docs and ADR-001, which all describe the hidden folder.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `auth`: the requested Drive scope, the "Drive access required" check, and a new notice before the Google pop-up.
- `drive-sync`: files live in a visible "Paisa Route" folder (find or create, duplicates, folder deleted by the user), remove-all, and the REST calls.

## Impact

- Code: `src/config.ts` (scope), `src/store/drive.ts` (folder find/create, list/create queries), `src/store/sync.ts` (folder id handling, remove-all), `src/views/Login.svelte` (notice), `src/i18n/dict.ts`, and the unit and e2e tests that fake Drive and Google.
- Docs: `public/privacy.html`, `public/terms.html`, `Docs/Setup/*`, ADR-001, ADR-006, ADR-008, ADR-017, ADR-020, the HLD/LLD/Development-Plan lines that name `drive.appdata` or `appDataFolder`, and the `auth` and `drive-sync` main specs at archive.
- Google Cloud Console (owner): add `drive.file` under Data Access and drop `drive.appdata`. Everyone who consented before is asked again.
- Out of scope: migration of old hidden data, shared or team folders, letting users pick the folder name or location.
