## Context

See proposal.md for why. Today `src/store/drive.ts` lists with `spaces=appDataFolder` and creates files with `parents:['appDataFolder']`; `src/store/sync.ts` is its only caller and caches file ids per device (`fileIds`). The scope is the single constant `DRIVE_SCOPE` in `src/config.ts`, checked by `hasDrive` in `src/auth/google.ts`. Sign-in opens from the button click in `src/views/Login.svelte`.

## Goals / Non-Goals

**Goals:** a visible "Paisa Route" folder holding the existing files unchanged; a notice before Google's screen on every sign-in tap; no change to merge, back-off or file formats.

**Non-Goals:** migration from the hidden area (owner decision), user-chosen folder name or location, using the full `drive` scope.

## Decisions

1. **Scope `drive.file`, not `drive`.** The app sees only what it created, so it can never read other Drive files. Alternative `drive` rejected: far wider access and a heavier Google review.
2. **Find the folder by name, among app-created folders.** Query `mimeType='application/vnd.google-apps.folder' and name='Paisa Route' and trashed=false`, ordered by `createdTime`; with `drive.file` only this app's folders can match. Create it in My Drive when missing.
3. **Resolve the folder once per sync run, never cache its id across runs** (like `ctx.listed` today). A trashed folder is still served by id and an empty list is normal for a new folder, so a cached id cannot be trusted. No device-record change. Two steps: `findFolder` is read-only (used by `list` and `restore()`, which must never create anything, so a user who abandons onboarding leaves no empty folder); `ensureFolder` runs only before the first create.
4. **Files are listed by parent across every matching folder**: `'<id>' in parents and trashed=false` for each, filtered by the `paisaflow-` name prefix, with queries URL-encoded and the name quoted safely. The existing duplicate-file folding then merges files from racing folders, so no file is stranded; the newer folder is left empty and ignored. Cached `fileIds` from the hidden area are stale: a 404 on them falls into the existing re-list path.
5. **Remove-all**: delete each file, then the folder (recursive, so files the user added are deleted too; the notice and privacy page say so). A 404 on either counts as removed; any other folder error rejects like a file error. The revoke step is unchanged.
6. **Notice in `Login.svelte`** as an in-page dialog opened by the Sign in button (offline is checked in the tap, before the dialog; Escape equals Cancel; focus is trapped; dialog state lives outside `busy` and survives the theme/language remount). Silent renewal and `renewInteractive` never show it; Continue calls `signIn()` synchronously from its click so the pop-up is not blocked. Cancel only closes the dialog. Alternative: a browser `confirm()`. Rejected: not translatable or styled, and some browsers suppress it.
7. **Keep the `NO_DRIVE_SCOPE` message** as is; it still reads correctly. `DRIVE_SCOPE` becomes the `drive.file` URL, so `SCOPES` and the check follow without further edits.
8. **No migration**: the old hidden files are left in place and ignored. A returning user whose device still has local data skips `restore()`, so the first sync creates the meta in the new folder; because older year files are not in the outbox, the first sync into a new or empty folder enqueues every local file once. A user on a device with no local copy starts empty and can restore from a JSON backup if they made one.

## Risks / Trade-offs

- [User edits or deletes files in the folder] -> notice warns; a deleted folder is recreated from the local copy on the next sync; a corrupt file already raises `invalidJson` and is never treated as empty.
- [User renames the folder] -> the app no longer finds it by name and creates a second "Paisa Route"; the old data stays in the renamed folder. Accepted; stated in the notice ("please don't rename").
- [Renamed folder: the app creates a second one and the old data stays orphaned in the renamed folder] -> accepted; the notice and privacy page say not to rename.
- [Everyone is asked for consent again] -> expected, since the scope changed.
- [Hidden data of earlier testers becomes unreachable] -> accepted by the owner; they can ask Google to remove the hidden data via Drive settings.
- [Google Cloud Console must list `drive.file`] -> owner step; sign-in fails with `invalid_scope` style errors until done.

## Migration Plan

1. Owner adds `drive.file` (and removes `drive.appdata`) under Data Access in Google Cloud Console.
2. Merge and deploy. A returning user's next silent renewal fails on the scope change and the chip shows "Tap to back up"; that tap goes straight to Google's consent screen (no notice) and the folder is created then. New sign-ins always see the notice.
3. Rollback: revert and redeploy; users are asked for consent again, and files in "Paisa Route" stay in Drive and are ignored by the old build.
