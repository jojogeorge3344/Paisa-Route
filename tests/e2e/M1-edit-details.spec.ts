// M1 S2 edit mode, #settings/details (M1-LLD §3.5, §4.2). Google and Drive faked with page.route; never real Google.
import { test, expect, type Page } from '@playwright/test';
import { openM6, store, captureToasts, toasts, ONBOARDED_PROFILE } from './seed.ts';

const open = async (page: Page, profile: object = {}) => {
  await captureToasts(page);
  await openM6(page, '#settings/details', { meta: { profile: { ...ONBOARDED_PROFILE, ...profile } } }); // seed() reloads: no signed-in user
  await expect(page.getByRole('heading', { name: 'Edit your details' })).toBeVisible();
};
const name = (page: Page) => page.getByLabel('Full name');
const job = (page: Page) => page.getByLabel('What do you do?');

test('TC-M1-113 / TC-M1-P12 after a reload the card and fields come from the stored profile', async ({ page }) => {
  await open(page);
  await expect(page.locator('.who b')).toHaveText('tester@example.com');
  await expect(name(page)).toHaveValue('Tester One');
  await expect(job(page)).toHaveValue('Salaried employee');
  await expect(page.getByLabel('Country code')).toHaveValue('+91');
  await expect(page.getByRole('textbox', { name: 'Mobile number' })).toHaveValue('9876543210');
  await expect(page.getByRole('button', { name: 'Save details' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByText(/Step 2 of 3/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Not you? Sign out' })).toHaveCount(0);
});

test('TC-M1-113 / TC-M1-P12 change job to Other + Nurse; income unchanged', async ({ page }) => {
  await open(page);
  await job(page).selectOption('Other');
  await page.getByLabel('Your job').fill('Nurse');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page).toHaveURL(/#settings\/prefs$/);
  await expect.poll(() => toasts(page)).toContain('Details saved');
  const { meta } = await store(page);
  expect(meta!.profile).toMatchObject({ job: 'Nurse', monthlyIncome: 50000, onboardedAt: ONBOARDED_PROFILE.onboardedAt, email: 'tester@example.com' });
});

test('TC-M1-113 a stored custom job loads as "Other" with that text', async ({ page }) => {
  await open(page, { job: 'Nurse' });
  await expect(job(page)).toHaveValue('Other');
  await expect(page.getByLabel('Your job')).toHaveValue('Nurse');
});

test('TC-M1-113 / TC-M1-N13 Cancel discards the change → #settings/prefs', async ({ page }) => {
  await open(page);
  await name(page).fill('Somebody Else');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/#settings\/prefs$/);
  expect((await store(page)).meta!.profile!.name).toBe('Tester One');
});
