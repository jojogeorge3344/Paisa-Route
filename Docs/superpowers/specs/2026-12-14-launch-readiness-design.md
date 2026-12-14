# Launch readiness: public web (approved 2026-12-14)

**Intent:** anyone with a Google account can sign in and use PaisaFlow from GitHub Pages.
**Non-goals:** Play Store, a server, translations and the remaining manual test cases.
**Approach:** close the gaps in the current app. One sensible way: the app already works as a static site, so nothing else is needed.

In this change:
1. `public/privacy.html` (Design Plan §13.4), linked from Login; the service worker must not replace it with the app.
2. Settings "Load sample data" refuses while a year on Drive is not on the device.
3. `npm audit` findings recorded in the Execution Log.
4. Google Client ID in `src/config.ts` (waits for the owner to create it).

Owner: create the Client ID, publish the consent screen, merge, test on real devices.
Contact on the privacy page: the repository's GitHub issues (no email was given).
