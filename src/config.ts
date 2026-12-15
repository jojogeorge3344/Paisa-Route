// One Web client ID for all users. Public by design (Design Plan §11): there is no client secret anywhere in this app.
// Supplied at build time as VITE_GOOGLE_CLIENT_ID (.env.local in dev, repo variable GOOGLE_CLIENT_ID in CI); see Docs/Setup/Google-Auth.md.
// Empty = not configured: sign-in refuses with CONFIG_MISSING instead of opening a pop-up that cannot work.
export const GOOGLE_CLIENT_ID: string = String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const SCOPES = `openid email profile ${DRIVE_SCOPE}`;

// Drive files, schema and sync timing (M7-LLD §2). Use these; never hard-code them elsewhere.
export const META_FILE = 'paisaflow-meta.json';
export const entriesFile = (y: number | string) => `paisaflow-entries-${y}.json`;
export const yearOfFile = (n: string): number | null => +(/^paisaflow-entries-(\d{4})\.json$/.exec(n)?.[1] ?? '') || null;
export const SCHEMA = 1;
export const DEBOUNCE_MS = 3000;
export const PULL_MS = 5 * 60_000;
export const BACKOFF_MS: readonly number[] = [5_000, 30_000, 120_000, 600_000]; // then stays at 600_000 (OP-M7-6)
export const TOMBSTONE_TTL_MS = 90 * 86_400_000;
// = ids of M6 SEED_TYPES / SEED_CATEGORIES (M6-LLD §2.2); never purged (R-M7-2)
export const SEED_IDS: ReadonlySet<string> = new Set(['t-exp', 't-inc', 't-rcv', 't-pay', 't-sav', 'c-rent', 'c-loan-emi', 'c-food',
  'c-petrol', 'c-car-service', 'c-mobile-recharge', 'c-electricity', 'c-shopping', 'c-entertainment', 'c-medical-misc',
  'c-emergency-fund', 'c-sip', 'c-salary', 'c-bonus-extra-income', 'c-hand-loan-given', 'c-borrowed']);

// Dashboard (M2-LLD §1, Overall LLD §8): longer ranges chart by month; a budget row turns amber from ALERT_PCT.
export const TREND_MAX_DAYS = 400;
export const ALERT_PCT = 80;
