// M1 S2 Your details (M1-LLD §3.5, §4.2). Google and Drive faked with page.route; never real Google.
import { test, expect, type Page } from '@playwright/test';
import { fakeGoogle, signedIn, store, fakeDrive, gisScript, NEW_USER, type DriveFiles } from './seed.ts';

const name = (page: Page) => page.getByLabel('Full name');
const job = (page: Page) => page.getByLabel('What do you do?');
const yourJob = (page: Page) => page.getByLabel('Your job');
const code = (page: Page) => page.getByLabel('Country code');
const mobile = (page: Page) => page.getByRole('textbox', { name: 'Mobile number' });
const go = (page: Page) => page.getByRole('button', { name: 'Continue' }).click();
const boot = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('paisaflow-boot') ?? '{}'));
const driveMeta = (files: DriveFiles) => [...files.values()].find((f) => f.name === 'paisaflow-meta.json');

async function openS2(page: Page) {
  const drive = await fakeGoogle(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();
  return drive;
}
async function fill(page: Page, v: { name?: string; job?: string; jobText?: string; cc?: string; phone?: string } = {}) {
  await name(page).fill(v.name ?? 'Akhil Raj');
  if (v.job !== '') await job(page).selectOption(v.job ?? 'Student');
  if (v.jobText !== undefined) await yourJob(page).fill(v.jobText);
  await code(page).selectOption(v.cc ?? '+91');
  await mobile(page).fill(v.phone ?? '9876543210');
}

test('TC-M1-102 S2 screen: step, account card, prefill, placeholders', async ({ page }) => {
  await openS2(page);
  await expect(page.getByText('Step 2 of 3 · Your details')).toBeVisible();
  await expect(page.getByText('Signed in with Google')).toBeVisible();
  await expect(page.getByText(NEW_USER.email)).toBeVisible();
  await expect(page.getByText('You can change these later in Settings › Preferences.')).toBeVisible();
  await expect(name(page)).toHaveValue(NEW_USER.name);
  await expect(job(page).locator('option')).toHaveCount(9); // placeholder + 8 jobs
  await expect(code(page).locator('option')).toHaveCount(10);
  await expect(code(page)).toHaveValue('+91');
  await expect(mobile(page)).toHaveAttribute('type', 'tel');
  await expect(mobile(page)).toHaveAttribute('placeholder', '98765 43210');
  await expect(yourJob(page)).toHaveCount(0);
});

test('TC-M1-102 / TC-M1-P04 valid details → meta, seeds, upload, boot sub, income step', async ({ page }) => {
  const drive = await openS2(page);
  await fill(page, { name: '  Akhil    Raj ', phone: '98765-43210' });
  await go(page);
  await expect(page).toHaveURL(/#welcome\/income$/);
  const { meta } = await store(page);
  expect(meta!.profile).toMatchObject({ sub: '1098', email: NEW_USER.email, name: 'Akhil Raj', job: 'Student', phoneCc: '+91', phone: '9876543210' });
  expect(meta!.profile!.onboardedAt).toBeUndefined();
  expect(meta!.prefs).toMatchObject({ lang: 'en', currency: '₹', miniSidebar: false });
  expect(['light', 'dark']).toContain(meta!.prefs!.theme);
  expect(meta!.types.map((x) => x.id).sort()).toEqual(['t-exp', 't-inc', 't-pay', 't-rcv', 't-sav']);
  for (const r of [...meta!.types, ...meta!.categories]) expect(r).toMatchObject({ updatedAt: 0, deviceId: 'seed' });
  expect((await boot(page)).sub).toBe('1098');
  await expect.poll(() => !!driveMeta(drive.files), { timeout: 8000 }).toBe(true); // uploaded without a reload
  expect(JSON.parse(driveMeta(drive.files)!.body).profile.phone).toBe('9876543210');
});

for (const [id, values, stored] of [
  ['TC-M1-P05 name "Al" accepted', { name: 'Al' }, { name: 'Al' }],
  ['TC-M1-005 / TC-M1-P06 Other + " Nurse " → job "Nurse"', { job: 'Other', jobText: ' Nurse ' }, { job: 'Nurse' }],
  ['TC-M1-010 / TC-M1-P07 +971 with 6 digits', { cc: '+971', phone: '123456' }, { phoneCc: '+971', phone: '123456' }],
  ['TC-M1-010 / TC-M1-P07 +44 with 14 digits', { cc: '+44', phone: '12345678901234' }, { phoneCc: '+44', phone: '12345678901234' }],
] as const) {
  test(id, async ({ page }) => {
    await openS2(page);
    await fill(page, values);
    await go(page);
    await expect(page).toHaveURL(/#welcome\/income$/);
    expect((await store(page)).meta!.profile).toMatchObject(stored);
  });
}

test('TC-M1-104 / TC-M1-N08 invalid +91 mobile keeps the typed values, focuses the field, saves nothing', async ({ page }) => {
  await openS2(page);
  await fill(page, { phone: '123' });
  await go(page);
  await expect(page.getByRole('alert')).toHaveText('Enter a valid 10-digit mobile number');
  await expect(name(page)).toHaveValue('Akhil Raj');
  await expect(job(page)).toHaveValue('Student');
  await expect(code(page)).toHaveValue('+91');
  await expect(mobile(page)).toHaveValue('123');
  await expect(mobile(page)).toBeFocused();
  await expect(page).toHaveURL(/#welcome$/);
  expect((await store(page)).meta).toBeNull();
});

for (const [id, values, message, focused] of [
  ['TC-M1-N05 one-char name', { name: ' A ' }, 'Enter your full name', name],
  ['TC-M1-N06 no job chosen', { job: '' }, 'Tell us what you do', job],
  ['TC-M1-N07 Other with blank job', { job: 'Other', jobText: '   ' }, 'Tell us what you do', yourJob],
  ['TC-M1-N09 +971 too short', { cc: '+971', phone: '12345' }, 'Enter a valid mobile number', mobile],
  ['TC-M1-N10 first error only', { name: 'A', job: '', phone: '1' }, 'Enter your full name', name],
] as const) {
  test(id, async ({ page }) => {
    await openS2(page);
    await fill(page, values);
    await go(page);
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(focused(page)).toBeFocused();
    await expect(page).toHaveURL(/#welcome$/);
  });
}

test('TC-M1-111 "Not you? Sign out" on S2 → S1; signing in again checks Drive again', async ({ page }) => {
  const drive = await openS2(page);
  await page.getByRole('button', { name: 'Not you? Sign out' }).click();
  await expect(page).toHaveURL(/#login$/);
  expect((await boot(page)).sub).toBeNull();
  drive.calls.length = 0;
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();
  expect(drive.calls.some((c) => c.method === 'GET')).toBe(true);
});

test('TC-M1-102 after a reload (no signed-in user, no profile) S2 works and keeps the boot sub', async ({ page }) => {
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript('ok') }));
  await fakeDrive(page).install();
  await signedIn(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();
  await expect(page.locator('.who img')).toHaveCount(0);
  await expect(page.locator('.who b')).toHaveText('');
  await expect(name(page)).toHaveValue('');
  await fill(page);
  await go(page);
  await expect(page).toHaveURL(/#welcome\/income$/);
  expect((await boot(page)).sub).toBe('1');
});
