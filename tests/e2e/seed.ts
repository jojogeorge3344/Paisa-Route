// Shared E2E harness (D-28): Google sign-in and Drive faked with page.route (ADR-022); never real Google.
import type { Page, Route } from '@playwright/test';

// GIS fake: "ok" answers every token request; "failFirst" fails the first silent one, as a blocked pop-up does.
// errorType → error_callback; granted: false → Drive box unticked; silentFailures: how many prompt '' requests fail.
// Each request's options are recorded in window.__tokenRequests.
export interface Gis { errorType?: string; granted?: boolean; silentFailures?: number; token?: string }
export function gisScript(mode: 'ok' | 'failFirst', o: Gis = {}) {
  return `let n = 0; window.__tokenRequests = []; window.google = { accounts: { oauth2: {
    initTokenClient: (cfg) => ({ requestAccessToken: (opts) => {
      window.__tokenRequests.push(opts);
      const type = ${JSON.stringify(o.errorType ?? '')};
      if (type) return cfg.error_callback({ type });
      if (opts?.prompt === '' && n++ < ${o.silentFailures ?? (mode === 'failFirst' ? 1 : 0)}) return cfg.callback({ error: 'popup_failed_to_open' });
      cfg.callback({ access_token: '${o.token ?? 't'}', expires_in: 3600 });
    } }),
    hasGrantedAllScopes: () => ${o.granted ?? true},
    revoke: (tok, done) => { (window.__revoked ??= []).push(tok); done(); },
  } } };`;
}

// In-memory "Paisa Route" folder (one virtual folder, id FOLDER) behind the Drive REST calls (M7-LLD §5).
// Pass `files` from another fakeDrive to share one folder between pages (two devices, TC-M6-117).
export type DriveFiles = Map<string, { name: string; body: string }>;
export function fakeDrive(page: Page, seed: Record<string, unknown> = {}, files: DriveFiles = new Map()) {
  const calls: { method: string; url: string }[] = [];
  let n = files.size;
  for (const [name, v] of Object.entries(seed)) files.set('f' + ++n, { name, body: JSON.stringify(v) });
  const handler = async (route: Route) => {
    const req = route.request(), method = req.method(), url = req.url();
    calls.push({ method, url });
    const id = /\/files\/([^?/]+)/.exec(url)?.[1];
    if (method === 'GET' && !id) {
      const q = new URL(url).searchParams.get('q') ?? '';
      if (q.includes('google-apps.folder')) return route.fulfill({ json: { files: [{ id: 'FOLDER' }] } });
      return route.fulfill({ json: { files: [...files].map(([fid, f]) => ({ id: fid, name: f.name, modifiedTime: '' })) } });
    }
    if (method === 'DELETE' && id === 'FOLDER') { files.clear(); return route.fulfill({ status: 204 }); }
    if (method === 'POST') {
      const parts = (req.postData() ?? '').split(/--[^\r\n]+/).filter((p) => p.includes('\r\n\r\n')).map((p) => p.split('\r\n\r\n')[1].trim());
      while (files.has('f' + ++n));
      const fid = 'f' + n;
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

// Silent token renewal checks the account through userinfo (M1 D4).
export const fakeUserinfo = (page: Page, user: object = { sub: '1', email: 'tester@example.com', name: 'Tester One' }) =>
  page.route('https://www.googleapis.com/oauth2/v3/userinfo', (r) => r.fulfill({ json: user }));

export const signedIn = (page: Page, lang = 'en') => fakeUserinfo(page).then(() =>
  page.addInitScript((l) => { if (!localStorage.getItem('paisaflow-boot')) localStorage.setItem('paisaflow-boot', JSON.stringify({ sub: '1', lang: l, theme: 'light' })); }, lang));

// Signed-out device with Google and an empty (or seeded) fake Drive: the M1 journeys start on S1.
export const NEW_USER = { sub: '1098', email: 'akhil@gmail.com', name: 'Akhil  Raj ' };
export async function fakeGoogle(page: Page, o: { gis?: Gis; user?: object; drive?: Record<string, unknown> } = {}) {
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript('ok', o.gis) }));
  await fakeUserinfo(page, o.user ?? NEW_USER);
  const drive = fakeDrive(page, o.drive);
  await drive.install();
  return drive;
}

export const ONBOARDED_PROFILE = { name: 'Tester One', email: 'tester@example.com', job: 'Salaried employee', phoneCc: '+91', phone: '9876543210',
  monthlyIncome: 50000, onboardedAt: '2026-12-13T10:00:00Z', updatedAt: 5, deviceId: 'd-x' };

// Signs in as sub '1' with an empty fake Drive, writes meta and entries straight into the app's IndexedDB
// through M7 local.applyMerged (same module instance as the app), then reloads on `hash`.
// opts.driveFiles: files only on Drive (e.g. an un-cached year); opts.files: share another page's Drive;
// opts.withSeeds: add M6 seedMeta() types/categories (ids not given in meta) inside the page.
export interface SeedOpts { driveFiles?: Record<string, unknown>; files?: DriveFiles; withSeeds?: boolean }
export async function seed(page: Page, meta: object, entriesByYear: Record<number, object[]> = {}, hash = '#dashboard', opts: SeedOpts = {}) {
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript('ok') }));
  const drive = fakeDrive(page, opts.driveFiles, opts.files);
  await drive.install();
  await signedIn(page);
  await page.goto('/');
  await page.waitForURL(/#welcome/); // boot has opened IndexedDB (no meta yet → onboarding)
  await page.evaluate(async ({ meta, entriesByYear, withSeeds }) => {
    const path = '/src/store/local.ts';
    const local = await import(/* @vite-ignore */ path);
    await local.open('1');
    // applyMerged routes this page to #dashboard, which would load Drive-only years (M2 §4.1) before the reload: keep sync off Drive.
    Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
    const m = { schema: 1, types: [], categories: [], fixed: [], budgets: [], ...meta } as Record<string, { id: string }[]>;
    if (withSeeds) {
      const s = (await import(/* @vite-ignore */ '/src/domain/settings.ts')).seedMeta();
      for (const k of ['types', 'categories'] as const) m[k] = [...s[k].filter((r: { id: string }) => !m[k].some((x) => x.id === r.id)), ...m[k]];
    }
    await local.applyMerged('paisaflow-meta.json', m);
    for (const [year, entries] of Object.entries(entriesByYear))
      await local.applyMerged(`paisaflow-entries-${year}.json`, { schema: 1, year: +year, entries });
  }, { meta, entriesByYear, withSeeds: !!opts.withSeeds });
  await page.goto('/' + hash);
  await page.reload();
  return drive;
}

// M6: onboarded account with the M6 seed types/categories, prefs and a Dec 2026 plan (salary 50,000); today = 2026-12-13.
export const M6_META = {
  profile: ONBOARDED_PROFILE,
  prefs: { lang: 'en', theme: 'light', currency: '₹', miniSidebar: false, updatedAt: 5, deviceId: 'd-x' },
  budgets: [{ id: 'b-2026-12', ym: '2026-12', salary: 50000, w: {}, updatedAt: 5, deviceId: 'd-x', deleted: false }],
};
export async function openM6(page: Page, hash: string, o: SeedOpts & { meta?: object; entries?: { date: string }[] } = {}) {
  await page.clock.setFixedTime(new Date(2026, 11, 13, 10)); // before seed(): boot runs postDue
  const byYear: Record<number, object[]> = {};
  for (const e of o.entries ?? []) (byYear[+e.date.slice(0, 4)] ??= []).push(e);
  return seed(page, { ...M6_META, ...o.meta }, byYear, hash, { withSeeds: true, ...o });
}

// Records every text the #toast shows (two toasts in a row would otherwise hide the first). Call before openM6/seed.
export const captureToasts = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { __toasts: string[] };
  w.__toasts = [];
  new MutationObserver(() => {
    const s = document.getElementById('toast')?.textContent;
    if (s && w.__toasts.at(-1) !== s) w.__toasts.push(s);
  }).observe(document, { subtree: true, childList: true, characterData: true });
});
export const toasts = (page: Page) => page.evaluate(() => (window as unknown as { __toasts: string[] }).__toasts);

// The app's own store (same module instance): meta and every entry incl. tombstones, 2024–2027.
export const store = (page: Page) => page.evaluate(async () => {
  const l = await import(/* @vite-ignore */ '/src/store/local.ts');
  const entries = [2024, 2025, 2026, 2027].flatMap((y) => l.fileSnapshot(`paisaflow-entries-${y}.json`)?.entries ?? []);
  return { meta: l.getMeta(), entries, outbox: (await l.outboxFiles()).map((o: { file: string }) => o.file) };
});
