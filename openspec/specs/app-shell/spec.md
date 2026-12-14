# app-shell Specification

## Purpose

Opens the app from local data, sends each user to the right screen for their sign-in and onboarding state, and frames every screen with an accessible, themed shell.

## Requirements

### Requirement: Boot from local data
Boot SHALL apply theme and language from the boot pointer before any screen, open the account database when a sub is set, apply `meta.prefs` theme and language, render from local data before any network call, then start sync. (AUTH-03, AUTH-04, WF-02 steps 1 and 4, NFR-01, ADR-002; TC-M7-205; QA TC-M7-P06, P10)

#### Scenario: Opens without network (TC-M7-P06 partial)
- **WHEN** a signed-in user reloads with Google APIs unreachable
- **THEN** `#dashboard` renders from IndexedDB

### Requirement: Route guard
With no signed-in user every route SHALL go to `#login`. Without a boot `sub`, a user counts as signed in only while signed in and confirmed by the Drive check to have no meta file. Step `details` SHALL go to `#welcome`, step `income` to `#welcome/income`. When onboarded, onboarding, unknown and empty routes SHALL go to `#dashboard`; others are kept. (WF-02 step 3, OP-M7-11, OP-M1-2, ADR-008; TC-M7-029, TC-M1-017, TC-M1-110; QA TC-M7-N08, N09, TC-M1-N12)

#### Scenario: Not signed in (TC-M7-N09)
- **WHEN** no user is on the device and `#tracker` is opened
- **THEN** the route becomes `#login`

#### Scenario: Unknown route (TC-M7-N08)
- **WHEN** an onboarded user opens `#nonsense`
- **THEN** the route becomes `#dashboard`

#### Scenario: Onboarding steps (TC-M7-029)
- **WHEN** a signed-in user's step is `details` or `income`
- **THEN** the route becomes `#welcome` or `#welcome/income`

#### Scenario: Known route kept
- **WHEN** an onboarded user opens `#settings/details`
- **THEN** the route stays `#settings/details`

#### Scenario: New user signed out
- **WHEN** a user who has no boot `sub` and was shown S2 signs out
- **THEN** every route goes to `#login`

#### Scenario: Restore still running (TC-M1-107)
- **WHEN** a user has signed in, has no boot `sub`, and the Drive check is running or has failed
- **THEN** a render does not route to `#welcome`

#### Scenario: Income step blocks other routes (TC-M1-110 / N12)
- **WHEN** a user on step `income` opens `#tracker` or `#reports`
- **THEN** the route becomes `#welcome/income`

#### Scenario: Onboarded routes (TC-M1-017)
- **WHEN** an onboarded user opens `#welcome` or `#budget?ready=1`
- **THEN** the first becomes `#dashboard` and the second is kept

### Requirement: Sign out from the shell
"Sign out" SHALL use the auth sign-out: upload the outbox for at most 3 s if a token is valid, stop sync, close the database, clear the boot sub (keeping language and theme) and clear the token without revoking it, then show `#login`. (WF-07, OP-M7-12, OP-M1-5, M1-LLD signOut; QA TC-M7-N07, TC-M1-P11)

#### Scenario: Sign out reaches login
- **WHEN** an onboarded user clicks "Sign out"
- **THEN** the route is `#login` and `paisaflow-boot.sub` is null

### Requirement: Shell, sidebar and drawer
The shell SHALL show nav in order Dashboard, Budget Planner, Financial Tracker, Reports, Settings (Fixed monthly, Categories, Types, Preferences, Language). At ≥ 900 px the sidebar is visible and the mini sidebar shows icons with `title` and `aria-label`; toggling it saves `prefs.miniSidebar`. Below 900 px a 44 px "Menu" button opens a drawer that Esc, scrim or navigation closes, returning focus to the button. (PRF-02, NFR-02; QA TC-M7-P11)

#### Scenario: Drawer at 360 px (TC-M7-P11 drawer)
- **WHEN** the viewport is 360 px, "Menu" is pressed and then Esc
- **THEN** the drawer opens, closes, and focus returns to "Menu"

#### Scenario: Mini sidebar saved (TC-M7-P01 e2e)
- **WHEN** the mini-sidebar toggle is pressed on desktop
- **THEN** one PATCH of `paisaflow-meta.json` follows and the chip reads "Saved to Google Drive · just now"

### Requirement: Sync chip
The chip SHALL have `role="status"` and show the sync status text; in state `token` it SHALL be a button reading "Tap to back up to Google Drive" that runs an interactive sync. (DP §6.6, NFR-03, AUTH-05, D-36; TC-M1-022, TC-M1-114; QA TC-M7-N03)

#### Scenario: Tap to back up (TC-M7-N03 e2e)
- **WHEN** silent token renewal fails after a change
- **THEN** the chip button reads "Tap to back up to Google Drive", and clicking it gets a token and the chip shows saved

#### Scenario: Tap uploads the outbox (TC-M1-114)
- **WHEN** the token has expired, silent renewal is blocked, the user edits details and taps the chip
- **THEN** `paisaflow-meta.json` is uploaded and the tap text disappears

### Requirement: Wrong account banner
When renewal picked another account, the chip in state `token` SHALL remain a button labelled "Choose <email> to back up this account's data.", and a tap SHALL still run an interactive sync, until the next successful renewal. `<email>` is the signed-in account's (never the picked one), also on a chip shown after the event. (AUTH-05, D-36; TC-M1-022)

#### Scenario: Wrong account banner (TC-M1-022)
- **WHEN** the sync state is `token` and auth reports `needsTap` with error WRONG_ACCOUNT for `a@b.c`, the user clicks the chip, then auth reports `ready`
- **THEN** the chip is a button reading "Choose a@b.c to back up this account's data.", the click runs an interactive sync, and after `ready` the text is gone

#### Scenario: Wrong account after reload
- **WHEN** after a reload renewal picks another account, and a sync chip appears afterwards
- **THEN** it reads "Choose <email> to back up this account's data." with the email from the local profile

### Requirement: Theme
Theme SHALL be light or dark (`auto` resolves from `prefers-color-scheme` and is only the boot default) and SHALL set `data-theme` on the root element. Choosing a theme SHALL save it to prefs when signed in and always to the boot pointer. `prefers-reduced-motion` SHALL disable animations; transitions SHALL be ≤ 300 ms. (PRF-02, DP §9, NFR-07; TC-M7-208; QA TC-M7-P11)

#### Scenario: Auto with dark OS
- **WHEN** theme `auto` is applied and the OS prefers dark
- **THEN** `data-theme` is `dark`

### Requirement: Accessible shared components
The toast SHALL use `aria-live="polite"` and hide after 2.6 s. The confirm dialog SHALL trap focus, cancel on Esc, and with `typeToConfirm` enable confirm only on the exact input. Inputs have labels and are ≥ 16 px; targets ≥ 44 px; a visible `:focus-visible` ring; focus moves to the page h1 on route change. (NFR-02, NFR-03; TC-M7-206; QA TC-M7-P11)

#### Scenario: Type to confirm
- **WHEN** a dialog with `typeToConfirm` "DELETE" is open
- **THEN** confirm is enabled only when the input equals "DELETE", and Esc resolves false

### Requirement: Escaping and token safety
User and Drive text SHALL be rendered as text, never as HTML; the escape helper SHALL replace `& < > " '`. The access token SHALL live only in memory: `localStorage` holds only `paisaflow-boot`, and no cookie holds a token. (NFR-04 Adapted, ADR-006, ADR-020; TC-M7-034, TC-M7-207; QA TC-M7-N11, N12)

#### Scenario: HTML escaped (TC-M7-034 / TC-M7-N12)
- **WHEN** `<img src=x onerror=alert(1)>"'&` is escaped
- **THEN** the result is `&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;`

#### Scenario: No stored token (TC-M7-N11 partial)
- **WHEN** a signed-in session is inspected
- **THEN** no token is in `localStorage` or cookies and scripts load only from self and `accounts.google.com`
