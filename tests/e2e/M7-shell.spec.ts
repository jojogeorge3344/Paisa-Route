// M7 app shell, guard and sync chip. Google sign-in and Drive are faked with page.route (ADR-022); never real Google.
import { test, expect, type Page, type Route } from '@playwright/test';

const ONBOARDED = { schema: 1, types: [], categories: [], fixed: [], budgets: [],
  profile: { name: 'Tester One', email: 'tester@example.com', job: 'Salaried employee', phoneCc: '+91', phone: '9876543210',
    monthlyIncome: 50000, onboardedAt: '2026-12-13T10:00:00Z', updatedAt: 5, deviceId: 'd-x' },
  prefs: { lang: 'en', theme: 'light', currency: '₹', miniSidebar: false, updatedAt: 5, deviceId: 'd-x' } };

// GIS fake: "ok" answers every token request; "failFirst" fails the first (silent) one, as a blocked pop-up does.
function gisScript(mode: 'ok' | 'failFirst') {
  return `window.google = { accounts: { oauth2: {
    initTokenClient: (cfg) => { let n = 0; return { requestAccessToken: () => cfg.callback(
      ${mode === 'failFirst'} && n++ === 0 ? { error: 'popup_failed_to_open' } : { access_token: 't', expires_in: 3600 }) }; },
    hasGrantedAllScopes: () => true,
  } } };`;
}

// In-memory appDataFolder behind the five Drive REST calls (M7-LLD §5).
function fakeDrive(page: Page, seed: Record<string, unknown> = {}) {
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

let gis: 'ok' | 'failFirst' = 'ok';
test.beforeEach(async ({ page }) => {
  gis = 'ok';
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript(gis) }));
});

const signedIn = (page: Page, lang = 'en') =>
  page.addInitScript((l) => { if (!localStorage.getItem('paisaflow-boot')) localStorage.setItem('paisaflow-boot', JSON.stringify({ sub: '1', lang: l, theme: 'light' })); }, lang);

test('TC-M7-N09 no user: #tracker → #login', async ({ page }) => {
  await page.goto('/#tracker');
  await expect(page).toHaveURL(/#login$/);
  await expect(page.getByRole('heading', { name: 'Welcome to PaisaFlow' })).toBeVisible();
});

test('TC-M7-N08 onboarded: #nonsense → #dashboard', async ({ page }) => {
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED }).install();
  await page.goto('/#nonsense');
  await expect(page).toHaveURL(/#dashboard$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('TC-M7-P01 mini-sidebar toggle → one PATCH meta; chip "Saved to Google Drive · just now"', async ({ page, isMobile }, info) => {
  test.skip(info.project.name === 'mobile' || isMobile, 'mini sidebar is desktop only');
  await signedIn(page);
  const drive = fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED });
  await drive.install();
  await page.goto('/#dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.locator('.side [role=status]')).toHaveText('Saved to Google Drive · just now');
  expect(drive.calls.filter((c) => c.method !== 'GET')).toEqual([]);
  await page.getByRole('button', { name: 'Collapse menu' }).click();
  await expect(page.locator('aside.side')).toHaveClass(/mini/);
  await expect.poll(() => drive.calls.filter((c) => c.method === 'PATCH').length, { timeout: 8000 }).toBe(1);
  expect(JSON.parse(drive.files.get('f1')!.body).prefs.miniSidebar).toBe(true);
  await page.getByRole('button', { name: 'Expand menu' }).click();
  await expect(page.locator('.side .sync')).toHaveText('Saved to Google Drive · just now', { timeout: 8000 });
});

test('TC-M7-N03 silent token fails → chip button "Tap to back up to Google Drive"; click → saved', async ({ page }) => {
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED }).install();
  await page.goto('/#dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible(); // meta now in IndexedDB
  gis = 'failFirst';
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  const chip = page.getByRole('button', { name: 'Tap to back up to Google Drive' }).first();
  await expect(chip).toBeAttached();
  await chip.dispatchEvent('click');
  await expect(page.locator('.sync').first()).toHaveText(/^Saved to Google Drive · just now$/);
});

test('TC-M7-119 Drive prefs.lang "ta" → html lang="ta", nav "டாஷ்போர்டு"', async ({ page }) => {
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': { ...ONBOARDED, prefs: { ...ONBOARDED.prefs, lang: 'ta' } } }).install();
  await page.goto('/#dashboard');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.locator('.side .nav').first()).toHaveText('டாஷ்போர்டு');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paisaflow-boot')!).lang)).toBe('ta');
});

test('TC-M7-P06 (partial) reload with googleapis aborted renders #dashboard from IndexedDB', async ({ page }) => {
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED }).install();
  await page.goto('/#dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('https://www.googleapis.com/**', (r) => r.abort());
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript('ok') }));
  await page.reload();
  await expect(page).toHaveURL(/#dashboard$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.locator('.sync').first()).toHaveText('Backup failed, retrying');
});

test('TC-M7-P11 (drawer) 360 px: Menu opens, Esc closes, focus returns to Menu', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'drawer is below 900 px');
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED }).install();
  await page.goto('/#dashboard');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  await expect(page.locator('aside.side')).toHaveClass(/open/);
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('aside.side')).not.toHaveClass(/open/);
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('.side').getByRole('button', { name: 'Reports' }).click();
  await expect(page).toHaveURL(/#reports$/);
  await expect(page.locator('aside.side')).not.toHaveClass(/open/);
});

test('TC-M7-N11 (partial) no token in localStorage, no cookies, scripts only self + accounts.google.com', async ({ page, context }) => {
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED }).install();
  await page.goto('/#dashboard');
  await expect(page.locator('.sync').first()).toHaveText(/Saved to Google Drive/);
  const store = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  expect(Object.keys(store)).toEqual(['paisaflow-boot']);
  expect(Object.keys(JSON.parse(store['paisaflow-boot']))).toEqual(['sub', 'lang', 'theme']);
  expect(await context.cookies()).toEqual([]);
  const origin = new URL(page.url()).origin;
  const srcs = await page.evaluate(() => [...document.scripts].map((s) => s.src).filter(Boolean));
  for (const s of srcs) expect(s.startsWith(origin) || s === 'https://accounts.google.com/gsi/client').toBe(true);
});

test('TC-M7-N07 / OP-M7-12 Sign out → #login, boot.sub null', async ({ page }, info) => {
  await signedIn(page);
  await fakeDrive(page, { 'paisaflow-meta.json': ONBOARDED }).install();
  await page.goto('/#dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('.side').getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/#login$/);
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paisaflow-boot')!))).toEqual({ sub: null, lang: 'en', theme: 'light' });
});

test.describe('PWA files and CSP', () => {
  test('manifest: name PaisaFlow, display standalone, theme_color #1240E0, background_color #F3F5FA', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(href).toBe('./manifest.webmanifest');
    const m = await (await request.get('/manifest.webmanifest')).json();
    expect(m).toMatchObject({ name: 'PaisaFlow', short_name: 'PaisaFlow', display: 'standalone', theme_color: '#1240E0',
      background_color: '#F3F5FA', start_url: './#dashboard', scope: './' });
  });

  test('D-11 manifest icons 192, 512 and maskable 512 are served as image/png', async ({ request }) => {
    const m = await (await request.get('/manifest.webmanifest')).json();
    expect(m.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}${i.purpose ? ' ' + i.purpose : ''}`))
      .toEqual(['192x192', '512x512', '512x512 maskable']);
    for (const i of m.icons) {
      const res = await request.get(new URL(i.src, 'http://localhost:5173/manifest.webmanifest').pathname);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toBe('image/png');
      expect((await res.body()).subarray(1, 4).toString()).toBe('PNG');
    }
  });

  test('sw.js served', async ({ request }) => {
    const res = await request.get('/sw.js');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain("'paisaflow-__APP_VERSION__'"); // stamped with the build time by vite.config.ts
    expect(body).toContain('url.origin !== location.origin'); // cross-origin (Google) never cached
  });

  test('TC-M7-N11 CSP meta: script-src only self + https://accounts.google.com/gsi/client; object-src none', async ({ page }) => {
    await page.goto('/');
    const csp = (await page.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content'))!;
    const dir = (n: string) => csp.split(';').map((s) => s.trim()).find((s) => s.startsWith(n + ' '));
    expect(dir('script-src')).toBe("script-src 'self' https://accounts.google.com/gsi/client");
    expect(dir('object-src')).toBe("object-src 'none'");
    expect(dir('default-src')).toBe("default-src 'self'");
    expect(csp).not.toMatch(/unsafe-eval|cdn\.|unpkg|jsdelivr/);
  });
});
