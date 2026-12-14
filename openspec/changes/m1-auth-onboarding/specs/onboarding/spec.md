# Spec Delta: onboarding

## Purpose

Takes a signed-in Google user either back to their restored data or through the first-login steps S1 Login, S2 Your details and S3 Monthly income, and lets them edit their details later. Detailed design: [Docs/LLD/M1-LLD.md §3.2–§4.3](../../../../../Docs/LLD/M1-LLD.md).

## ADDED Requirements

### Requirement: Login screen
S1 SHALL show the heading "Welcome to PaisaFlow", "Sign in with your Google account. New here? The same button creates your account.", one "Sign in with Google" button and the footnote "Your data is saved to your account, so it comes back on any phone or computer where you sign in."; at ≥ 900 px the brand panel "Every rupee, in one clear view.". (AUTH-01, AUTH-07, OP-M1-1; TC-M1-205)

#### Scenario: Google button only (OP-M1-1)
- **WHEN** S1 is shown
- **THEN** there is no email or password field, no "Forgot password?", no "Keep me signed in on this device", no create-account or demo box

#### Scenario: No password code shipped (TC-M1-205)
- **WHEN** the entry chunk of the build and `src/` are searched
- **THEN** none of `password`, `demo1234`, `pwForm`, `createForm`, `resetForm`, `Forgot password`, `@demo.app` is found

### Requirement: Theme and language before sign-in
S1 SHALL offer a theme button (`aria-label` "Dark mode" / "Light mode") and a "Language" menu of the 6 languages that closes on outside tap or Esc and re-translates the whole page. Signed out, choices SHALL be saved only to the boot pointer and SHALL survive a reload. (AUTH-03, ADR-019; TC-M1-202; QA TC-M1-P03)

#### Scenario: Theme and language persist (TC-M1-P03)
- **WHEN** a signed-out user switches to dark mode and Deutsch, then reloads
- **THEN** S1 is dark and in German

### Requirement: Restore or onboard after sign-in
After sign-in with no local meta, S1 SHALL show "Restoring your data…" and check Drive for up to 15 s. No meta file → S2 at `#welcome`, without writing the boot `sub` or a meta. A meta file found, or local meta present → refresh email and picture (never the name), write the boot `sub`, apply theme and language, start sync, post due fixed costs and open the next step or `#dashboard`. (WF-01, WF-02, ONB-08, ADR-007, ADR-008; TC-M1-101, TC-M1-105, TC-M1-116; QA TC-M1-P01, P02)

#### Scenario: New user (TC-M1-101 / P01)
- **WHEN** a user signs in and Drive has no meta file
- **THEN** "Restoring your data…" shows, the route becomes `#welcome` and the boot `sub` is not written

#### Scenario: Returning user (TC-M1-105 / P02)
- **WHEN** a user signs in and Drive has an onboarded meta file
- **THEN** the route becomes `#dashboard` and S2 / S3 are never shown

#### Scenario: Drive prefs win (TC-M1-116)
- **WHEN** the boot language is `ml` and the restored meta has language `de`
- **THEN** the app shows German and the boot language becomes `de`

#### Scenario: Screen redrawn during the check
- **WHEN** the language or theme changes (a merged meta, or a tap) while S1 shows "Restoring your data…" or the Drive message
- **THEN** the spinner, or the message and "Try again", stays and no second sign-in can be started

### Requirement: Drive unreachable at first sign-in
If the Drive check fails or takes over 15 s, S1 SHALL show "Couldn't reach Google Drive to check for your data. Check your connection and try again." and a "Try again" button that repeats the check without a new Google pop-up. The boot `sub` and meta SHALL NOT be written and onboarding SHALL NOT start. (OP-M1-2, ADR-008; TC-M1-107; QA TC-M1-N03)

#### Scenario: Drive list fails (TC-M1-107 / N03)
- **WHEN** a user signs in and the Drive list request fails
- **THEN** the message and "Try again" show, the route is not `#welcome`, and no meta is stored

#### Scenario: Try again succeeds
- **WHEN** Drive works again and the user taps "Try again"
- **THEN** the user is routed and Google was asked for a token only once

### Requirement: Open offline from local data
With a boot `sub` and an onboarded local meta, the app SHALL open from local data with no Google or Drive call before the first screen, including offline. Each account SHALL use its own database `paisaflow-<sub>`; another account on the device SHALL see none of its records, including from a sync that was still running at sign-out. (AUTH-04, ADR-007; TC-M1-109, TC-M1-112)

#### Scenario: Offline reopen (TC-M1-109)
- **WHEN** an onboarded user reopens the app offline
- **THEN** `#dashboard` opens with no Google or Drive request before it renders

#### Scenario: Second account (TC-M1-112)
- **WHEN** account A signs out and account B signs in on the same device
- **THEN** B sees none of A's records and A's database is unchanged

#### Scenario: Slow Drive at sign-out (TC-M1-112)
- **WHEN** A signs out while A's Drive download is pending, B signs in, and the download then arrives
- **THEN** nothing of A is written to B's database or Drive, even if A's request must renew its token, and B's sync runs without waiting for it

### Requirement: Onboarding step
The step SHALL come only from meta: no meta, or a profile missing job or phone → `details`; no monthly income above 0 or no onboarded time → `income`; otherwise `done`. A merge from another device that completes onboarding SHALL move a waiting device on. (ONB-01, ONB-07, ADR-008, OP-M1-3; TC-M1-015, TC-M1-016, TC-M1-106; QA TC-M1-P10)

#### Scenario: Details missing (TC-M1-015)
- **WHEN** the meta is absent or has only a phone or only a job
- **THEN** the step is `details`

#### Scenario: Income missing (TC-M1-016 / P10)
- **WHEN** the meta has job and phone but no monthly income or no onboarded time
- **THEN** the step is `income`, and on a new device the route is `#welcome/income`

#### Scenario: Finished elsewhere (TC-M1-106b)
- **WHEN** a device waits on S3 with the income field focused and a merge brings a meta with income and onboarded time
- **THEN** the device moves to `#dashboard` at once, without the field losing focus first

### Requirement: Your details validation
S2 SHALL check name, then job, then phone, and show only the first error: name trimmed with spaces collapsed, under 2 characters → "Enter your full name"; job not chosen, or "Other" with blank "Your job" → "Tell us what you do"; phone with spaces and `-` removed, +91 not matching a 10-digit number starting 6–9 → "Enter a valid 10-digit mobile number", other codes not 6–14 digits → "Enter a valid mobile number". (ONB-03, ONB-04, FRD §4.2; TC-M1-001…011; QA TC-M1-N05…N10, P05, P07)

#### Scenario: Short name (TC-M1-001 / N05)
- **WHEN** the name is "  A  "
- **THEN** the error is "Enter your full name" on the name field

#### Scenario: Name normalised (TC-M1-002 / P05)
- **WHEN** the name is "  Akhil    Raj " or "Al"
- **THEN** it is accepted, the first stored as "Akhil Raj"

#### Scenario: Other job blank (TC-M1-004 / N07)
- **WHEN** the job is "Other" and "Your job" is blank
- **THEN** the error is "Tell us what you do" on "Your job"

#### Scenario: Unknown code treated as +91 (TC-M1-007 / N08)
- **WHEN** the code is "+999" and the phone "5876543210"
- **THEN** the error is "Enter a valid 10-digit mobile number"

#### Scenario: Other country (TC-M1-009, TC-M1-010 / N09, P07)
- **WHEN** the code is "+971" with "12345", or "+971" with "123456"
- **THEN** the first gives "Enter a valid mobile number" and the second is accepted

#### Scenario: First error only (TC-M1-011 / N10)
- **WHEN** name, job and phone are all invalid
- **THEN** only the name error is shown

### Requirement: Your details screen
S2 SHALL show "Step 2 of 3 · Your details", an account card "Signed in with Google" with photo and email, "Tell us about you", "You can change these later in Settings › Preferences.", Full name (prefilled), "What do you do?" (8 jobs, "Choose your work"), "Your job" only for "Other", "Country code" (10 codes, +91 default, not translated), Mobile number (`type="tel"`, "98765 43210"), "Continue" and "Not you? Sign out". (ONB-02, ONB-03, ONB-10; TC-M1-003, TC-M1-102)

#### Scenario: Other shows Your job (TC-M1-005 / P06)
- **WHEN** the user picks "Other" and types " Nurse "
- **THEN** "Your job" is shown and the stored job is "Nurse"

### Requirement: Account card and prefill
S2, also in edit mode, SHALL take the card's email and photo from the signed-in Google user, else the stored profile; prefill the name from the stored profile, else Google; and prefill job and mobile number from the stored profile. It SHALL work with no signed-in user and no profile. (ONB-02, ONB-09; TC-M1-102, TC-M1-113)

#### Scenario: No signed-in user and no profile
- **WHEN** S2 opens after a reload with a boot `sub` and no meta, and the user enters valid details and taps "Continue"
- **THEN** the card shows no photo or email, the boot `sub` is kept and the route is `#welcome/income`

### Requirement: Invalid details keep the draft
On a validation error S2 SHALL show the message in an announced banner, keep every typed value, move focus to the invalid field and save nothing. (ONB-04, NFR-03; TC-M1-104; QA TC-M1-N08)

#### Scenario: Invalid mobile (TC-M1-104 / N08)
- **WHEN** the user enters "Akhil Raj", Student, +91, "123" and taps "Continue"
- **THEN** "Enter a valid 10-digit mobile number" shows, all values stay, focus is on the mobile field and no meta is stored

### Requirement: Continue creates the account meta
"Continue" with valid details SHALL create the meta: profile, preferences (boot language or English, boot theme with `auto` resolved, "₹", compact sidebar off) and unchanged seed types and categories (`updatedAt` 0, device "seed"). It SHALL write the boot `sub`, upload `paisaflow-meta.json` without a reload and open `#welcome/income`. An existing meta only gets its profile updated. (ONB-05, ONB-07, OP-M1-3, OP-M1-7, ADR-015; TC-M1-018, TC-M1-102; QA TC-M1-P04)

#### Scenario: Valid details (TC-M1-102 / P04)
- **WHEN** a new user enters "  Akhil    Raj ", Student, +91, "98765-43210" and taps "Continue"
- **THEN** the route is `#welcome/income`, the profile name is "Akhil Raj" and phone "9876543210", types `t-exp`…`t-sav` have `updatedAt` 0, `paisaflow-meta.json` is uploaded to Drive and the boot `sub` is "1098"

### Requirement: Income validation
The income SHALL have commas and spaces removed and be rounded to whole rupees; a result that is not above 0 SHALL show "Enter your monthly income", keep the typed value, focus the field and create no budget. (ONB-03, OP-M1-6, FRD §4.3; TC-M1-012, TC-M1-013, TC-M1-014; QA TC-M1-N11, P09)

#### Scenario: Grouped amount (TC-M1-014 / P09)
- **WHEN** the income is "1,00,000"
- **THEN** it is accepted as 100000

#### Scenario: Rounding (TC-M1-013)
- **WHEN** the income is "45000.6" or "0.4"
- **THEN** the first is 45001 and the second gives "Enter your monthly income"

#### Scenario: Invalid income (TC-M1-012 / N11)
- **WHEN** the income is "", "0", "-500" or "abc"
- **THEN** "Enter your monthly income" shows, the value stays and no budget is created

### Requirement: Monthly income screen
S3 SHALL show "Step 3 of 3 · Monthly income", "How much do you get each month?", "Your salary or total monthly income. We'll split it into a budget plan for you.", a focused income field with the currency prefix, chips ₹20,000 / ₹35,000 / ₹50,000 / ₹75,000 / ₹1,00,000 that fill it, the hint "Rent, EMIs and other fixed costs can be added any time in Settings › Fixed monthly — they come off first.", "Show my budget plan" and "Not you? Sign out". (ONB-02, ONB-03, ONB-10; TC-M1-014)

#### Scenario: Chip fills the field
- **WHEN** the user taps "₹50,000"
- **THEN** the income field holds 50000

### Requirement: Show my budget plan
"Show my budget plan" SHALL save the first budget for the current local month before marking the profile onboarded with the income, then open `#budget?ready=1` and toast "Welcome to PaisaFlow, <first name>!". If marking fails after the budget, reopening SHALL show S3 and a retry SHALL keep one budget for the month. (ONB-05, ONB-06, ADR-008, FRD §1.2; TC-M1-103, TC-M1-115; QA TC-M1-P08)

#### Scenario: First budget (TC-M1-103 / P08)
- **WHEN** on 2026-12-13 Akhil taps "₹50,000" then "Show my budget plan"
- **THEN** the route is `#budget?ready=1`, the toast is "Welcome to PaisaFlow, Akhil!", one budget `b-2026-12` with salary 50000 exists and the profile has income 50000 and an onboarded time

#### Scenario: Crash between writes (TC-M1-115)
- **WHEN** saving the onboarded profile fails after the budget was saved and the user retries
- **THEN** S3 shows again and there is still exactly one `b-2026-12`

### Requirement: Edit your details
`#settings/details` SHALL show S2 as "Edit your details" with no step indicator, "Save details" and "Cancel". A stored job not in the list SHALL load as "Other" with that text. Save SHALL update only name, job and phone (income and onboarded time unchanged), toast "Details saved" and open `#settings/prefs`; Cancel SHALL discard changes and open `#settings/prefs`. (ONB-09; TC-M1-113; QA TC-M1-P12, N13)

#### Scenario: After a reload (TC-M1-113 / P12)
- **WHEN** an onboarded user reloads and opens `#settings/details`
- **THEN** the account card shows the stored email, and name, job and mobile number are prefilled from the profile

#### Scenario: Change job (TC-M1-113 / P12)
- **WHEN** an onboarded user picks "Other", types "Nurse" and taps "Save details"
- **THEN** "Details saved" shows, the route is `#settings/prefs`, the job is "Nurse" and the income is unchanged

#### Scenario: Cancel (N13)
- **WHEN** the user changes the name and taps "Cancel"
- **THEN** the route is `#settings/prefs` and the profile is unchanged

#### Scenario: Stored custom job
- **WHEN** the stored job is "Nurse"
- **THEN** the job select shows "Other" and "Your job" shows "Nurse"

### Requirement: Sign out from onboarding
"Not you? Sign out" on S2 and S3 SHALL sign the user out to S1, keeping language, theme and the account database. (ONB-10, WF-07; TC-M1-111; QA TC-M1-P11)

#### Scenario: Not you (TC-M1-111 / P11)
- **WHEN** the user taps "Not you? Sign out" on S3
- **THEN** S1 shows, the boot `sub` is null, language and theme are kept and `paisaflow-1098` exists

#### Scenario: Not you on S2 (TC-M1-111)
- **WHEN** a new user taps "Not you? Sign out" on S2
- **THEN** the route is `#login`, not `#welcome`, and signing in again shows "Restoring your data…" before S2
