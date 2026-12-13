// Public by design (Design Plan §11): there is no client secret anywhere in this app.
// Replace with the Web client ID from Google Cloud › Credentials (see Docs/Setup/Phase-1-Setup.md).
export const GOOGLE_CLIENT_ID = 'REPLACE_WITH_CLIENT_ID.apps.googleusercontent.com';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const SCOPES = `openid email profile ${DRIVE_SCOPE}`;
