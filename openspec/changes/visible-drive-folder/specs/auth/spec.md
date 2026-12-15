# Spec Delta

## ADDED Requirements

### Requirement: Notice before Google sign-in
Every tap on "Sign in with Google" SHALL first show a notice, in the user's language, that PaisaFlow will create a "Paisa Route" folder in their Google Drive to save their data, and that its files should not be edited or deleted. The notice SHALL offer Continue and Cancel only. Continue SHALL open the Google pop-up inside that tap; Cancel SHALL close the notice, open nothing at Google and leave the sign-in screen unchanged.

#### Scenario: Continue
- **WHEN** the user taps "Sign in with Google" and then Continue
- **THEN** the Google account chooser opens

#### Scenario: Cancel and try again
- **WHEN** the user taps Cancel, then taps "Sign in with Google" again
- **THEN** no Google pop-up opened after the first tap, and the same notice shows again

#### Scenario: Offline
- **WHEN** the device is offline and the user taps "Sign in with Google"
- **THEN** the OFFLINE message shows as before and no notice opens

#### Scenario: Escape
- **WHEN** the notice is open and the user presses Escape
- **THEN** it closes like Cancel

#### Scenario: Silent renewal
- **WHEN** a token is renewed silently or from the backup chip
- **THEN** no notice is shown

## MODIFIED Requirements

### Requirement: Google-only sign-in
Sign-in SHALL use the Google token pop-up with account chooser (`prompt: "select_account"`) and scope exactly `openid email profile https://www.googleapis.com/auth/drive.file`. The pop-up SHALL open only inside the user's tap on Continue in the notice, and the "Sign in with Google" button SHALL stay disabled until Google sign-in has loaded. On success the user's `sub`, email, name and picture are known and the auth state is `ready`. (AUTH-01, AUTH-02, ADR-006; TC-M1-201 manual; QA TC-M1-P01)

#### Scenario: Successful sign-in
- **WHEN** the user taps "Sign in with Google", taps Continue and picks an account granting all scopes
- **THEN** the auth state becomes `ready` with that account's `sub` and email, and auth listeners are told

### Requirement: Drive access required
If the granted scopes do not include the Drive file scope, sign-in SHALL fail with NO_DRIVE_SCOPE "PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.", the token SHALL be discarded, user info SHALL NOT be fetched and the state SHALL stay `signedOut`. (ADR-006; TC-M1-020; QA TC-M1-N04)

#### Scenario: Drive box unticked (TC-M1-020 / N04)
- **WHEN** the user signs in without granting the Drive scope
- **THEN** the NO_DRIVE_SCOPE message shows, no user-info request is made and the auth state is `signedOut`
