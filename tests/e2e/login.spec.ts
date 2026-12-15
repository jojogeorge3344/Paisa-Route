// E2E-10 smoke (sign in, sign out) with Google faked at the network layer.
import { test, expect } from '@playwright/test';
import { fakeDrive } from './seed.ts';

const FAKE_GIS = `window.google = { accounts: { oauth2: {
  initTokenClient: (cfg) => ({ requestAccessToken: () => cfg.callback({ access_token: 't', expires_in: 3600 }) }),
  hasGrantedAllScopes: () => true,
} } };`;

test.beforeEach(async ({ page }) => {
  await fakeDrive(page).install(); // sign-in checks Drive for existing data
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_GIS }));
  await page.route('https://www.googleapis.com/oauth2/v3/userinfo', (r) =>
    r.fulfill({ json: { sub: '1', email: 'tester@example.com', name: 'Tester' } }));
});

test('sign in shows the account, sign out returns to login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to PaisaFlow' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('tester@example.com')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
});
