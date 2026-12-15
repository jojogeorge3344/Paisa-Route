// M1 S1 Login and session start (M1-LLD §3.4, §4.1). Google and Drive faked with page.route; never real Google.
import { test, expect, type Page } from '@playwright/test';
import { fakeDrive, fakeGoogle, fakeUserinfo, store, ONBOARDED_PROFILE } from './seed.ts';

const button = (page: Page) => page.getByRole('button', { name: 'Sign in with Google' });
const boot = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('paisaflow-boot') ?? '{}'));
const tokenRequests = (page: Page) => page.evaluate(() => (window as unknown as { __tokenRequests: unknown[] }).__tokenRequests.length);

test('OP-M1-1 / TC-M1-205 AUTH-01: one Google button, no email or password UI; brand panel from 900 px', async ({ page, isMobile }, info) => {
  await fakeGoogle(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to PaisaFlow' })).toBeVisible();
  await expect(page.getByText('Sign in with your Google account. New here? The same button creates your account.')).toBeVisible();
  await expect(page.getByText('Your data is saved to your account, so it comes back on any phone or computer where you sign in.')).toBeVisible();
  await expect(button(page)).toBeEnabled();
  await expect(page.locator('input')).toHaveCount(0);
  await expect(page.getByText(/Forgot|Keep me signed in|Create account|Demo/i)).toHaveCount(0);
  const brand = page.getByRole('heading', { name: 'Every rupee, in one clear view.' });
  if (info.project.name === 'desktop') await expect(brand).toBeVisible();
  else await expect(brand).toBeHidden();
});

for (const [id, gis, message] of [
  ['TC-M1-019 / TC-M1-N01 cancelled pop-up', { errorType: 'popup_closed' }, 'Sign-in was cancelled.'],
  ['TC-M1-019 pop-up blocked', { errorType: 'popup_failed_to_open' }, 'Allow pop-ups for PaisaFlow, then try again.'],
  ['TC-M1-020 / TC-M1-N04 Drive box unticked', { granted: false }, 'PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.'],
] as const) {
  test(id, async ({ page }) => {
    const drive = await fakeGoogle(page, { gis });
    await page.goto('/');
    await button(page).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(page).toHaveURL(/#login$/);
    await expect(button(page)).toBeEnabled();
    expect(drive.calls).toEqual([]);
    expect((await boot(page)).sub ?? null).toBeNull();
  });
}

test('TC-M1-108 / TC-M1-N02 offline: no pop-up', async ({ page, context }) => {
  await fakeGoogle(page);
  await page.goto('/');
  await expect(button(page)).toBeEnabled();
  await context.setOffline(true);
  await button(page).click();
  await expect(page.getByRole('alert')).toHaveText("You're offline. Connect to the internet to sign in.");
  expect(await tokenRequests(page)).toBe(0);
});

test('TC-M1-202 / TC-M1-P03 theme and language before sign-in persist; menu closes on Esc and outside tap', async ({ page }) => {
  await fakeGoogle(page);
  await page.goto('/');
  const html = page.locator('html');
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Light mode' })).toBeFocused();

  const lang = page.getByRole('button', { name: 'Language' });
  await lang.click();
  await expect(page.getByRole('menuitemradio')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(lang).toBeFocused();
  await lang.click();
  await page.mouse.click(5, 700); // outside the menu (at 360 px it covers the heading)
  await expect(page.getByRole('menu')).toHaveCount(0);

  await lang.click();
  await page.getByRole('menuitemradio', { name: /Deutsch/ }).click();
  await expect(html).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('button', { name: 'Mit Google anmelden' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sprache' })).toBeFocused();
  expect(await boot(page)).toMatchObject({ lang: 'de', theme: 'dark', sub: null });
  await page.reload();
  await expect(html).toHaveAttribute('lang', 'de');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Mit Google anmelden' })).toBeVisible();
});

test('OP-M1-1 opening #login directly while signed out shows S1', async ({ page }) => {
  await fakeGoogle(page);
  await page.goto('/#login');
  await expect(button(page)).toBeEnabled();
});

// ---------- restore or onboard (M1-LLD §3.4) ----------
const DRIVE_DOWN = "Couldn't reach Google Drive to check for your data. Check your connection and try again.";
const onboarded = (prefs: object = {}) => ({ 'paisaflow-meta.json': { schema: 1, types: [], categories: [], fixed: [], budgets: [],
  profile: { ...ONBOARDED_PROFILE, sub: '1098', email: 'old@example.com' },
  prefs: { lang: 'en', theme: 'light', currency: '₹', miniSidebar: false, updatedAt: 5, deviceId: 'd-x', ...prefs } } });
const dashboard = (page: Page) => page.getByRole('heading', { name: 'Dashboard' });
const signIn = async (page: Page) => { await page.goto('/'); await button(page).click(); await page.getByRole('button', { name: 'Continue' }).click(); };
// Holds (or fails) every Drive call until release() is called.
async function holdDrive(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('https://www.googleapis.com/drive/**', async (r) => { await gate; await r.fallback(); });
  return release;
}
// Every value of every store of every IndexedDB database of the app, as one string.
const dump = (page: Page) => page.evaluate(async () => {
  const out: Record<string, unknown[]> = {};
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise<IDBDatabase>((res) => { const r = indexedDB.open(name!); r.onsuccess = () => res(r.result); });
    for (const s of db.objectStoreNames) out[`${name}/${s}`] = await new Promise((res) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); });
    db.close();
  }
  return out;
});

test('TC-M1-101 / TC-M1-P01 new user → restoring, then #welcome; boot sub not written, no meta', async ({ page }) => {
  await fakeGoogle(page);
  const release = await holdDrive(page);
  await signIn(page);
  await expect(page.getByText('Restoring your data…')).toBeVisible();
  await expect(button(page)).toHaveCount(0);
  // Screen redrawn during the check: the spinner stays and no second sign-in can be started.
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(page.getByText('Restoring your data…')).toBeVisible();
  await expect(button(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#login$/);
  release();
  await expect(page).toHaveURL(/#welcome$/);
  expect((await boot(page)).sub ?? null).toBeNull();
  expect((await dump(page))['paisaflow-1098/meta']).toEqual([]);
});

test('TC-M1-105 / TC-M1-P02 onboarded meta in Drive → #dashboard; email refreshed, name kept', async ({ page }) => {
  const drive = await fakeGoogle(page, { drive: onboarded() });
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();
  await expect(page).toHaveURL(/#dashboard$/);
  expect((await boot(page)).sub).toBe('1098');
  await expect.poll(() => JSON.parse(drive.files.get('f1')!.body).profile, { timeout: 8000 })
    .toMatchObject({ email: 'akhil@gmail.com', name: 'Tester One' });
});

test('TC-M1-107 / TC-M1-N03 Drive list fails → message and Try again, no second pop-up', async ({ page }) => {
  await fakeGoogle(page, { drive: onboarded() });
  const down = (r: import('@playwright/test').Route) => r.abort();
  await page.route('https://www.googleapis.com/drive/**', down);
  await signIn(page);
  await expect(page.getByRole('alert')).toHaveText(DRIVE_DOWN);
  await expect(page).toHaveURL(/#login$/);
  await expect(button(page)).toHaveCount(0);
  expect((await boot(page)).sub ?? null).toBeNull();
  expect((await dump(page))['paisaflow-1098/meta']).toEqual([]);
  await page.getByRole('button', { name: 'Dark mode' }).click(); // redraw keeps the message
  await expect(page.getByRole('alert')).toHaveText(DRIVE_DOWN);
  await page.unroute('https://www.googleapis.com/drive/**', down);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(dashboard(page)).toBeVisible();
  expect(await tokenRequests(page)).toBe(1);
});

test('TC-M1-107 Drive check over 15 s → message and Try again', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-13T10:00:00') });
  await fakeGoogle(page);
  await holdDrive(page);
  await signIn(page);
  await expect(page.getByText('Restoring your data…')).toBeVisible();
  await page.clock.fastForward(15_000);
  await expect(page.getByRole('alert')).toHaveText(DRIVE_DOWN);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect((await boot(page)).sub ?? null).toBeNull();
});

test('TC-M1-105 year file over 15 s → #dashboard anyway, meta is in', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-13T10:00:00') });
  await fakeGoogle(page, { drive: { ...onboarded(), 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [] } } });
  let reached!: () => void;
  const held = new Promise<void>((r) => { reached = r; });
  await page.route(/\/drive\/.*\/files\/f2\?alt=media/, () => reached()); // the year file never answers
  await signIn(page);
  await held;
  await page.clock.fastForward(15_000);
  await expect(dashboard(page)).toBeVisible();
  await expect(page.getByText(DRIVE_DOWN)).toHaveCount(0);
  expect((await boot(page)).sub).toBe('1098');
});

test('TC-M1-116 Drive prefs.lang de overrides boot ml', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('paisaflow-boot')) localStorage.setItem('paisaflow-boot', JSON.stringify({ sub: null, lang: 'ml', theme: 'light' })); });
  await fakeGoogle(page, { drive: onboarded({ lang: 'de' }) });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ml');
  await page.locator('.gbtn').click();
  await page.locator('.modal .btn.pri').click(); // the notice's Continue (the page is in Malayalam)
  await expect(page).toHaveURL(/#dashboard$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  expect((await boot(page)).lang).toBe('de');
});

test('TC-M1-023 / TC-M1-N14 the token string is stored nowhere', async ({ page, context }) => {
  await fakeGoogle(page, { drive: onboarded(), gis: { token: 'ya29.FAKE-TOKEN' } });
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();
  const all = JSON.stringify([await dump(page), await page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }, document.cookie]), await context.cookies()]);
  expect(all).toContain('akhil@gmail.com');
  expect(all).not.toContain('ya29.FAKE-TOKEN');
});

test('TC-M1-109 onboarded device offline opens #dashboard from local data with no Google or Drive call', async ({ page }) => {
  const drive = await fakeGoogle(page, { drive: onboarded() });
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();
  await expect.poll(() => drive.calls.filter((c) => c.method === 'PATCH').length, { timeout: 8000 }).toBe(1); // email refresh pushed
  await expect.poll(async () => (await store(page)).outbox).toEqual([]); // nothing left for the old page to push on unload
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  const calls: string[] = [];
  page.on('request', (r) => { if (r.url().startsWith('https://www.googleapis.com/')) calls.push(r.url()); });
  await page.reload();
  await expect(dashboard(page)).toBeVisible();
  expect(await tokenRequests(page)).toBe(0);
  expect(calls).toEqual([]);
});

test('TC-M1-112 a second account sees none of the first account\'s data', async ({ page }, info) => {
  await fakeGoogle(page, { drive: onboarded() });
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('.side').getByRole('button', { name: 'Sign out' }).click();
  await expect(button(page)).toBeEnabled();
  const before = (await dump(page))['paisaflow-1098/meta'];

  await fakeUserinfo(page, { sub: '2', email: 'b@example.com', name: 'Bee' });
  await fakeDrive(page).install(); // B's Paisa Route folder is empty (the last route wins)
  await button(page).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/#welcome$/);
  await expect(page.getByText('b@example.com')).toBeVisible();
  await expect(page.getByText('Tester One')).toHaveCount(0);
  const after = await dump(page);
  expect(after['paisaflow-2/meta']).toEqual([]);
  expect(after['paisaflow-1098/meta']).toEqual(before);
});


test('notice: Cancel returns to S1 with no pop-up, and the next tap shows it again', async ({ page }) => {
  await fakeGoogle(page);
  await page.goto('/');
  await button(page).click();
  const notice = page.getByRole('dialog');
  await expect(notice).toContainText('Paisa Route');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(notice).toHaveCount(0);
  expect(await tokenRequests(page)).toBe(0);
  await expect(page).toHaveURL(/#login$/);
  await button(page).click();
  await expect(notice).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notice).toHaveCount(0);
  expect(await tokenRequests(page)).toBe(0);
});
