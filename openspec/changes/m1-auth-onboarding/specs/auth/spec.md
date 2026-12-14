# Spec Delta: auth

## Purpose

Signs the user in with Google only, keeps the access token in memory, renews it silently or on a tap for the same account, and signs out or revokes access. Detailed design: [Docs/LLD/M1-LLD.md §3.1](../../../../../Docs/LLD/M1-LLD.md).

## ADDED Requirements

### Requirement: Google-only sign-in
Sign-in SHALL use the Google token pop-up with account chooser (`prompt: "select_account"`) and scope exactly `openid email profile https://www.googleapis.com/auth/drive.appdata`. The pop-up SHALL open only inside the "Sign in with Google" tap, and the button SHALL stay disabled until Google sign-in has loaded. On success the user's `sub`, email, name and picture are known and the auth state is `ready`. (AUTH-01, AUTH-02, ADR-006; TC-M1-201 manual; QA TC-M1-P01)

#### Scenario: Successful sign-in
- **WHEN** the user taps "Sign in with Google" and picks an account granting all scopes
- **THEN** the auth state becomes `ready` with that account's `sub` and email, and auth listeners are told

### Requirement: Sign-in errors
Sign-in SHALL fail without writing anything and with one code: closing or denying the pop-up → CANCELLED "Sign-in was cancelled."; pop-up blocked → POPUP_BLOCKED "Allow pop-ups for PaisaFlow, then try again."; offline before the tap → OFFLINE "You're offline. Connect to the internet to sign in." with no pop-up; user-info failure → NETWORK; script not loaded → GIS_LOAD. (AUTH-02, OP-M1-2, OP-M1-4, D-35; TC-M1-019, TC-M1-108; QA TC-M1-N01, N02)

#### Scenario: Pop-up closed (TC-M1-019 / N01)
- **WHEN** Google reports `popup_closed` or `access_denied`
- **THEN** sign-in fails with CANCELLED and S1 shows "Sign-in was cancelled." in an alert

#### Scenario: Offline (TC-M1-108 / N02)
- **WHEN** the device is offline and the user taps "Sign in with Google"
- **THEN** no pop-up opens and S1 shows "You're offline. Connect to the internet to sign in."

#### Scenario: Pop-up blocked
- **WHEN** Google reports `popup_failed_to_open`
- **THEN** sign-in fails with POPUP_BLOCKED

### Requirement: Drive access required
If the granted scopes do not include Drive app data, sign-in SHALL fail with NO_DRIVE_SCOPE "PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.", the token SHALL be discarded, user info SHALL NOT be fetched and the state SHALL stay `signedOut`. (ADR-006; TC-M1-020; QA TC-M1-N04)

#### Scenario: Drive box unticked (TC-M1-020 / N04)
- **WHEN** the user signs in without granting the Drive scope
- **THEN** the NO_DRIVE_SCOPE message shows, no user-info request is made and the auth state is `signedOut`

### Requirement: Token kept in memory only
The access token and its expiry SHALL live only in memory. They SHALL NOT be written to `localStorage`, cookies, IndexedDB or logs. No refresh token or client secret SHALL be used. (ADR-006, DP §13.2; TC-M1-023; QA TC-M1-N14)

#### Scenario: Token nowhere in storage (TC-M1-023 / N14)
- **WHEN** a user has signed in with token `ya29.FAKE-TOKEN` and onboarding has written data
- **THEN** the token string is not found in `localStorage`, `document.cookie` or any IndexedDB store

### Requirement: Token renewal
A cached token SHALL be reused while at least 60 s remain. Otherwise a silent request (`prompt: ""`, `login_hint` = the user's email) SHALL renew it. Renewal SHALL never reject: on failure it returns no token and the state becomes `needsTap`. Concurrent callers SHALL share one request. A forced invalidation SHALL make the next call renew. (AUTH-05, DP §4.3, DP §6.7, ADR-006; TC-M1-021, TC-M1-203 manual)

#### Scenario: Cached token (TC-M1-021a)
- **WHEN** a token with 5 minutes left is requested
- **THEN** it is returned and Google is not called

#### Scenario: Silent renewal (TC-M1-021b)
- **WHEN** a token with 30 s left is requested and Google returns a new token for the same `sub`
- **THEN** the new token is returned, the request used `prompt: ""` and the user's email as hint, and the state is `ready`

#### Scenario: Silent renewal fails (TC-M1-021c)
- **WHEN** the token has expired and the silent request fails
- **THEN** no token is returned and the state is `needsTap`

#### Scenario: Concurrent callers
- **WHEN** two renewals are requested at the same time
- **THEN** both get the same token from one Google request

### Requirement: Superseded token requests
A request replaced by a newer one or by sign-out SHALL resolve to no token (a replaced sign-in fails with CANCELLED), store nothing and leave the auth state unchanged. (ADR-006)

#### Scenario: Silent renewal replaced
- **WHEN** a silent renewal is pending and an interactive renewal is started
- **THEN** the silent call returns no token, stores nothing and does not change the state

### Requirement: Same account on renewal
Every renewed token SHALL be checked against the signed-in account (`sub` of the session, or the boot `sub` after reload). A token for another account SHALL be dropped, the state SHALL become `needsTap` and listeners SHALL receive error WRONG_ACCOUNT; local data is untouched. (ADR-006 §5–§7, D-36; TC-M1-022)

#### Scenario: Another account picked (TC-M1-022)
- **WHEN** renewal returns a token whose user `sub` differs from the signed-in `sub`
- **THEN** no token is returned, the state is `needsTap` with error WRONG_ACCOUNT, and the next request asks Google again

### Requirement: Interactive renewal on tap
An interactive renewal SHALL call Google synchronously inside the user's tap (no wait before the pop-up) so the browser does not block it, and SHALL resolve to no token at once if Google sign-in is not loaded yet. (AUTH-05, ADR-006; TC-M1-114)

#### Scenario: Gesture kept
- **WHEN** an interactive renewal is started
- **THEN** Google's token request has been made before the call returns

### Requirement: Sign out
Sign out SHALL, if a valid token exists, try to upload the outbox for at most 3 s (errors ignored), then stop sync without waiting for an upload still in flight, clear the token and set state `signedOut`, clear the boot `sub` (keeping language and theme), close the database without deleting it, and show S1. It SHALL NOT revoke Google access. It SHALL also work after the database was deleted. (WF-07, ONB-10, OP-M1-5, ADR-006 §8, ADR-007 §5; TC-M1-111; QA TC-M1-P11)

#### Scenario: Sign out keeps local data (TC-M1-111 / P11)
- **WHEN** a signed-in user signs out
- **THEN** the boot `sub` is cleared, language and theme are kept, `paisaflow-<sub>` still exists, Google access is not revoked and S1 shows

#### Scenario: Sync hangs
- **WHEN** the outbox upload never finishes
- **THEN** sign-out still completes after 3 s with the token cleared

#### Scenario: Renewal resolves after sign-out
- **WHEN** a renewal is pending at sign-out and resolves afterwards
- **THEN** it returns no token, the state stays `signedOut` and no error is reported

### Requirement: Revoke access
Revoke SHALL ask Google to revoke the current token when one exists and do nothing otherwise. It SHALL be used only by Delete my data. (ADR-017, DP §13.3)

#### Scenario: Revoke with a token
- **WHEN** revoke is called while a token exists
- **THEN** Google revoke is called with that token
