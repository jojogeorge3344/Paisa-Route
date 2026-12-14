// M1 S1 Login and session start (M1-LLD §3.4, §4.1). Google and Drive faked with page.route; never real Google.
import { test, expect, type Page } from '@playwright/test';
import { fakeGoogle } from './seed.ts';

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
