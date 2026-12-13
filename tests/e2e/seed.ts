// Shared E2E harness (D-28): Google sign-in and Drive faked with page.route (ADR-022); never real Google.
import type { Page, Route } from '@playwright/test';

// GIS fake: "ok" answers every token request; "failFirst" fails the first (silent) one, as a blocked pop-up does.
export function gisScript(mode: 'ok' | 'failFirst') {
  return `window.google = { accounts: { oauth2: {
    initTokenClient: (cfg) => { let n = 0; return { requestAccessToken: () => cfg.callback(
      ${mode === 'failFirst'} && n++ === 0 ? { error: 'popup_failed_to_open' } : { access_token: 't', expires_in: 3600 }) }; },
    hasGrantedAllScopes: () => true,
  } } };`;
}

// In-memory appDataFolder behind the five Drive REST calls (M7-LLD §5).
export function fakeDrive(page: Page, seed: Record<string, unknown> = {}) {
  const files = new Map<string, { name: string; body: string }>();
  const calls: { method: string; url: string }[] = [];
  let n = 0;
  for (const [name, v] of Object.entries(seed)) files.set('f' + ++n, { name, body: JSON.stringify(v) });
  const handler = async (route: Route) => {
    const req = route.request(), method = req.method(), url = req.url();
    calls.push({ method, url });
    const id = /\/files\/([^?/]+)/.exec(url)?.[1];
    if (method === 'GET' && !id) return route.fulfill({ json: { files: [...files].map(([fid, f]) => ({ id: fid, name: f.name, modifiedTime: '' })) } });
    if (method === 'POST') {
      const parts = (req.postData() ?? '').split(/--[^\r\n]+/).filter((p) => p.includes('\r\n\r\n')).map((p) => p.split('\r\n\r\n')[1].trim());
      const fid = 'f' + ++n;
      files.set(fid, { name: JSON.parse(parts[0]).name, body: parts[1] });
      return route.fulfill({ json: { id: fid } });
    }
    const f = id ? files.get(id) : undefined;
    if (!f) return route.fulfill({ status: 404, json: { error: { errors: [{ reason: 'notFound' }] } } });
    if (method === 'GET') return route.fulfill({ body: f.body, contentType: 'application/json' });
    if (method === 'PATCH') { f.body = req.postData() ?? ''; return route.fulfill({ json: { id } }); }
    files.delete(id!);
    return route.fulfill({ status: 204 });
  };
  return { files, calls, install: () => page.route('https://www.googleapis.com/drive/**', handler).then(() => page.route('https://www.googleapis.com/upload/**', handler)) };
}

export const signedIn = (page: Page, lang = 'en') =>
  page.addInitScript((l) => { if (!localStorage.getItem('paisaflow-boot')) localStorage.setItem('paisaflow-boot', JSON.stringify({ sub: '1', lang: l, theme: 'light' })); }, lang);

export const ONBOARDED_PROFILE = { name: 'Tester One', email: 'tester@example.com', job: 'Salaried employee', phoneCc: '+91', phone: '9876543210',
  monthlyIncome: 50000, onboardedAt: '2026-12-13T10:00:00Z', updatedAt: 5, deviceId: 'd-x' };

// Signs in as sub '1' with an empty fake Drive, writes meta and entries straight into the app's IndexedDB
// through M7 local.applyMerged (same module instance as the app), then reloads on `hash`.
export async function seed(page: Page, meta: object, entriesByYear: Record<number, object[]> = {}, hash = '#dashboard') {
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript('ok') }));
  await page.route('https://www.googleapis.com/oauth2/v3/userinfo', (r) => r.fulfill({ json: { sub: '1', email: 'tester@example.com' } }));
  const drive = fakeDrive(page);
  await drive.install();
  await signedIn(page);
  await page.goto('/');
  await page.waitForURL(/#welcome/); // boot has opened IndexedDB (no meta yet → onboarding)
  await page.evaluate(async ({ meta, entriesByYear }) => {
    const path = '/src/store/local.ts';
    const local = await import(/* @vite-ignore */ path);
    await local.open('1');
    await local.applyMerged('paisaflow-meta.json', { schema: 1, types: [], categories: [], fixed: [], budgets: [], ...meta });
    for (const [year, entries] of Object.entries(entriesByYear))
      await local.applyMerged(`paisaflow-entries-${year}.json`, { schema: 1, year: +year, entries });
  }, { meta, entriesByYear });
  await page.goto('/' + hash);
  await page.reload();
  return drive;
}
