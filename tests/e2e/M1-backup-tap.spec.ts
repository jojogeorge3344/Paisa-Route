// M1 AUTH-05: expired token, silent renewal blocked, one tap backs up (M1-LLD §4.4). Google and Drive faked.
import { test, expect } from '@playwright/test';
import { fakeGoogle, store, ONBOARDED_PROFILE } from './seed.ts';

test('TC-M1-114 the change is saved locally, the chip asks for a tap, and the tap uploads it', async ({ page }, info) => {
  await page.clock.install({ time: new Date(2026, 11, 13, 10) });
  const drive = await fakeGoogle(page, { gis: { silentFailures: 1 }, drive: { 'paisaflow-meta.json': {
    schema: 1, types: [], categories: [], fixed: [], budgets: [], profile: { ...ONBOARDED_PROFILE, sub: '1098' } } } });
  const uploaded = () => JSON.parse([...drive.files.values()][0].body).profile.name as string;
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect.poll(async () => (await store(page)).outbox).toEqual([]);

  await page.clock.setSystemTime(new Date(2026, 11, 13, 11, 1)); // the token is past its hour; no timer fires
  await page.goto('/#settings/details');
  await page.getByLabel('Full name').fill('Changed Name');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect.poll(async () => (await store(page)).meta!.profile!.name).toBe('Changed Name'); // saved locally
  const chip = page.locator(info.project.name === 'mobile' ? '.topbar .sync' : '.side .sync');
  await expect(chip).toHaveText('Tap to back up to Google Drive', { timeout: 10_000 });
  expect(uploaded()).toBe('Tester One');

  await chip.click();
  await expect.poll(uploaded).toBe('Changed Name');
  await expect(chip).toHaveText(/^Saved to Google Drive/);
});
