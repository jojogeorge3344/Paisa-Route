# M7 Platform, Storage & Sync — Test Cases

Version 1.0 · 14 December 2026 · Baseline: Google Drive design (ADR-001). Spec Ref points to [Test-Spec](../../Test-Spec/M7-Test-Spec.md), FRD and BRD IDs.

Positive: 11 · Negative: 12 · Total: 23

| TC ID | Feature / Screen | Scenario | Type | Preconditions | Steps | Test Data | Expected Result | Priority | Spec Ref | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-M7-P01 | Sync | Change reaches Google Drive | Positive | Online, signed in | 1. Add an entry<br>2. Wait 3 s | - | Chip "Saved to Google Drive · just now" | High | TC-M7-102 |  |  |
| TC-M7-P02 | Sync | Offline changes then reconnect | Positive | Offline | 1. Add 3 entries<br>2. Go online | - | Chip "Offline: changes saved on this phone", then saved | High | TC-M7-113 |  |  |
| TC-M7-P03 | Sync | Two devices merge edits | Positive | Devices A and B offline | 1. A edits e-1 and adds e-2<br>2. B deletes e-1 later<br>3. Both sync | - | Both: e-1 deleted, e-2 present | High | ADR-018, TC-M7-101 |  |  |
| TC-M7-P04 | Sync | Other device's entry appears | Positive | App open on A; B adds an entry | 1. Wait up to 5 min | - | Entry appears on A; view refreshes (not while typing) | Medium | TC-M7-115 |  |  |
| TC-M7-N01 | Sync | Server error retries | Negative | Drive returns 500 three times | 1. Make a change | - | Chip "Backup failed, retrying"; retries at 5 s, 30 s, 2 min; then saved | Medium | TC-M7-111 |  |  |
| TC-M7-N02 | Sync | Drive storage full | Negative | Drive quota exceeded | 1. Add an entry | - | Chip "Your Google Drive is full; backup paused"; entry still saved locally | High | TC-M7-110 |  |  |
| TC-M7-N03 | Sync | Token expired | Negative | Silent token renewal fails | 1. Make a change<br>2. Tap the chip | - | Chip "Tap to back up to Google Drive"; tap renews and syncs | High | TC-M7-107 |  |  |
| TC-M7-N04 | Sync | Drive permission removed | Negative | Drive returns 403 insufficientPermissions | 1. Make a change | - | Chip "Tap to back up to Google Drive"; local data unchanged; no retry loop | Medium | TC-M7-109 |  |  |
| TC-M7-N05 | Sync | App data deleted in Drive | Negative | User removed app data in Drive | 1. Make a change | - | File recreated from local copy; no data lost | Medium | TC-M7-105 |  |  |
| TC-M7-P05 | Restore | New device restore | Positive | Drive has meta and 2024–2026 files with an open 2024 loan | 1. Sign in on new device | - | All years downloaded; 2024 loan visible | High | TC-M7-116 |  |  |
| TC-M7-N06 | Restore | Drive list fails during restore | Negative | Drive list returns network error | 1. Sign in on new device | - | Restore fails with an error; nothing written; not treated as a new account | High | TC-M7-123 |  |  |
| TC-M7-N07 | Storage | Accounts are isolated | Negative | Two Google accounts on one phone | 1. Sign in A, add data<br>2. Sign out, sign in B | - | B sees none of A's data | High | ADR-007, TC-M7-035, TC-M7-202 |  |  |
| TC-M7-P06 | Storage | Opens offline from cache | Positive | Signed in before | 1. Turn network off<br>2. Open app | - | Dashboard opens from local data, no Google call first | High | AUTH-04, TC-M1-109, TC-M7-205 |  |  |
| TC-M7-N08 | Routing | Unknown route | Negative | Onboarded | 1. Open #nonsense | #nonsense | Redirected to #dashboard | Medium | TC-M7-029 |  |  |
| TC-M7-N09 | Routing | Not signed in | Negative | No user on device | 1. Open #tracker | - | Redirected to #login | High | TC-M7-029 |  |  |
| TC-M7-N10 | i18n | Missing translation falls back | Negative | German selected; a key not translated | 1. Open the screen | - | English text shown, no blank/key name | Low | TC-M7-030 |  |  |
| TC-M7-P07 | i18n | Brand, emails and codes not translated | Positive | Malayalam selected | 1. Open Preferences | - | "PaisaFlow", email and "+91" unchanged | Low | FRD §9.6, TC-M7-032 |  |  |
| TC-M7-P08 | i18n | All languages switch without reload | Positive | - | 1. Switch through all 6 languages | - | Sidebar, forms, toasts, chip, months, weekdays change without reload | Medium | LNG-01, TC-M7-204 |  |  |
| TC-M7-N11 | Security | No token in storage; CSP | Negative | Signed in | 1. DevTools: check CSP, network, localStorage, cookies | - | No CDN requests; no token stored; no CSP violations | High | ADR-020, TC-M7-207 |  |  |
| TC-M7-N12 | Security | HTML escaped everywhere | Negative | - | 1. Enter HTML in a name / note / category | `<img src=x onerror=alert(1)>` | Shown as text; no script runs | High | TC-M7-034 |  |  |
| TC-M7-P09 | PWA | Android TWA app | Positive | TWA build installed | 1. Open app<br>2. Sign in<br>3. Go offline | - | No browser bar; sign-in works; works offline after first open | Medium | TC-M7-203 |  |  |
| TC-M7-P10 | Performance | Cold start | Positive | Mid-range Android on 4G | 1. Cold start app | - | First screen ≤ 3 s | Medium | NFR-01, TC-M7-205 |  |  |
| TC-M7-P11 | Accessibility | Keyboard, screen reader, reduced motion | Positive | 360 px; keyboard; screen reader; reduced motion on | 1. Navigate the app | - | Drawer opens/closes with Esc; focus visible; chip changes announced; no animations | Medium | NFR-02, NFR-03, NFR-07, TC-M7-206, TC-M7-208 |  |  |
