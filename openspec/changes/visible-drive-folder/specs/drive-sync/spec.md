# Spec Delta

## ADDED Requirements

### Requirement: Paisa Route folder
All PaisaFlow data files SHALL live in one folder named "Paisa Route" in the user's My Drive, created by the app when missing. The app SHALL look only among folders it created itself (scope `drive.file`) and SHALL ignore trashed ones. Looking SHALL never create a folder; it SHALL be created only just before the first file is uploaded. If more than one exists, new files go in the oldest and the files of all of them are merged.

#### Scenario: First sign-in
- **WHEN** no "Paisa Route" folder exists for the account
- **THEN** one is created in My Drive and the data files are created inside it

#### Scenario: Returning user on a new device
- **WHEN** the account already has a "Paisa Route" folder created by this app
- **THEN** it is reused and its files are restored

#### Scenario: Two folders
- **WHEN** two devices created a "Paisa Route" folder at the same time and each wrote files into its own
- **THEN** both devices read the files of both folders, merge them, write to the oldest, and no file is lost

#### Scenario: Nothing created before there is data
- **WHEN** a new user opens the app and leaves before finishing onboarding
- **THEN** no folder was created in Drive

#### Scenario: Returning user with local data, empty folder
- **WHEN** a device has local data and the account has no "Paisa Route" folder
- **THEN** the folder is created and every local file (meta and all years) is uploaded

#### Scenario: Data deleted on purpose elsewhere
- **WHEN** the user ran Delete my data on device A, and device B, still holding local data, then syncs
- **THEN** B re-uploads its data to a new folder; this is intended, so the privacy page asks users to sign out other devices first

#### Scenario: Folder deleted by the user
- **WHEN** the user deletes or trashes the folder in Drive
- **THEN** the next sync creates a new one and uploads the local copy, with no data lost on the device

## MODIFIED Requirements

### Requirement: File sync
Syncing a file SHALL: stop with state `offline` when offline or `token` without a token; resolve ids; download and fold duplicates; merge; apply locally; create (multipart into the "Paisa Route" folder) or update; delete duplicates; clear the outbox; record `lastSync`. An empty local meta SHALL never be uploaded. (DP §6.2, §6.5, ADR-008; TC-M7-104–106; QA TC-M7-N05; Review Focus 2, 4)

#### Scenario: Missing file created (TC-M7-104)
- **WHEN** the file does not exist in Drive
- **THEN** it is POSTed with the "Paisa Route" folder id as its parent and its id is stored in the device file ids

#### Scenario: App data deleted in Drive (TC-M7-105 / TC-M7-N05)
- **WHEN** the cached file id returns 404
- **THEN** the file list is re-read and the file is created from the local copy with no data lost

#### Scenario: Duplicate files (TC-M7-106)
- **WHEN** two `paisaflow-entries-2027.json` files exist
- **THEN** they are merged, the smaller id is PATCHed and the other is DELETEd

#### Scenario: Meta before onboarding
- **WHEN** local meta is null
- **THEN** `paisaflow-meta.json` is not uploaded

#### Scenario: Local apply fails
- **WHEN** applying the merged file locally fails
- **THEN** nothing is uploaded and the outbox row is kept

#### Scenario: Two devices converge (TC-M7-101 / TC-M7-P03)
- **WHEN** device A edits `e-1` and adds `e-2`, device B later deletes `e-1`, and both sync
- **THEN** both devices show `e-1` deleted and `e-2` present

### Requirement: Remove all Drive data
Remove-all SHALL list every file in the "Paisa Route" folder and delete each, counting 404 as removed, then delete the folder (404 counted as removed; this also deletes anything the user added to it) and clear the cached file and folder ids. Any other error SHALL reject. (ADR-017; TC-M7-043, TC-M7-122)

#### Scenario: Delete everything (TC-M7-043 / TC-M7-122)
- **WHEN** the folder holds 4 files, one not cached and one returning 404
- **THEN** all 4 and the folder are treated as removed and the cached ids are empty; a 500 makes the call reject

### Requirement: Drive REST client
Only the sync layer SHALL call Drive, using REST v3 calls (find or create the folder, list, download, multipart create, media PATCH, DELETE) with a bearer token. Non-2xx SHALL raise a Drive error with status and reason; a network failure SHALL raise status 0 reason `network`; invalid JSON SHALL raise status 500. (DP §6.5, L3; TC-M7-104)

#### Scenario: List request
- **WHEN** files are listed with token `tok` and the "Paisa Route" folder has id `F1`
- **THEN** a GET goes to `…/drive/v3/files` with the URL-encoded query `'F1' in parents and trashed=false` and `fields=files(id,name,modifiedTime)`, with `Authorization: Bearer tok`

#### Scenario: Folder lookup request
- **WHEN** the folder is looked up with token `tok`
- **THEN** a GET goes to `…/drive/v3/files` with the URL-encoded query `mimeType='application/vnd.google-apps.folder' and name='Paisa Route' and trashed=false`, `orderBy=createdTime` and `fields=files(id,createdTime)`; no folder is created by the lookup

#### Scenario: Folder creation request
- **WHEN** the folder is created
- **THEN** a POST creates a file named "Paisa Route" with mime type `application/vnd.google-apps.folder` in My Drive

#### Scenario: Network failure
- **WHEN** fetch throws a `TypeError`
- **THEN** a Drive error with status 0 and reason `network` is raised
