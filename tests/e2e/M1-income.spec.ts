// M1 S3 Monthly income (M1-LLD §3.5, §4.3). Google and Drive faked with page.route; never real Google.
import { test, expect, type Page } from '@playwright/test';
import { fakeGoogle, seed, store, captureToasts, toasts, ONBOARDED_PROFILE, type DriveFiles } from './seed.ts';

const PROFILE = { sub: '1098', email: 'akhil@gmail.com', name: 'Akhil Raj', job: 'Student', phoneCc: '+91', phone: '9876543210', updatedAt: 5, deviceId: 'd-x' };
const FOOD = { id: 'c-food', name: 'Food', typeId: 't-exp', kind: 'expense', grp: 'need', pct: 18, color: '#F08C00', updatedAt: 0, deviceId: 'seed', deleted: false };
const META = { schema: 1, types: [], categories: [FOOD], fixed: [], budgets: [], profile: PROFILE };
const income = (page: Page) => page.getByLabel('Monthly salary / income');
const show = (page: Page) => page.getByRole('button', { name: 'Show my budget plan' });
const boot = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('paisaflow-boot') ?? '{}'));
const heading = (page: Page) => page.getByRole('heading', { name: 'How much do you get each month?' });
const dbNames = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));

// A new device signing in to an account that stopped after S2 (Drive meta without income).
async function openS3(page: Page, meta: object = META) {
  await page.clock.setFixedTime(new Date(2026, 11, 13, 10));
  await captureToasts(page);
  const drive = await fakeGoogle(page, { drive: { 'paisaflow-meta.json': meta } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(heading(page)).toBeVisible();
  return drive;
}

test('TC-M1-106 / TC-M1-P10 Drive meta without income on a new device → #welcome/income screen', async ({ page }) => {
  await openS3(page);
  await expect(page).toHaveURL(/#welcome\/income$/);
  await expect(page.getByText('Step 3 of 3 · Monthly income')).toBeVisible();
  await expect(page.getByText("Your salary or total monthly income. We'll split it into a budget plan for you.")).toBeVisible();
  await expect(page.getByText('Rent, EMIs and other fixed costs can be added any time in Settings › Fixed monthly — they come off first.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Not you? Sign out' })).toBeVisible();
  await expect(income(page)).toBeFocused();
  await expect(income(page)).toHaveAttribute('inputmode', 'numeric');
  await expect(page.locator('.chip')).toHaveText(['₹20,000', '₹35,000', '₹50,000', '₹75,000', '₹1,00,000']);
});

test('TC-M1-103 / TC-M1-P08 chip ₹50,000 → b-2026-12, onboarded, #budget?ready=1, toast', async ({ page }) => {
  await openS3(page);
  await page.getByRole('button', { name: '₹50,000' }).click();
  await expect(income(page)).toHaveValue('50000');
  await show(page).click();
  await expect(page).toHaveURL(/#budget\?ready=1$/);
  await expect.poll(() => toasts(page)).toContain('Welcome to PaisaFlow, Akhil!');
  const { meta } = await store(page);
  expect(meta!.budgets.map((b) => [b.id, b.salary])).toEqual([['b-2026-12', 50000]]);
  expect(meta!.budgets[0].w).toEqual({ 'c-food': 18 });
  expect(meta!.profile!.monthlyIncome).toBe(50000);
  expect(meta!.profile!.onboardedAt).toBeTruthy();
});

test('TC-M1-014 / TC-M1-P09 "1,00,000" accepted as 100000', async ({ page }) => {
  await openS3(page);
  await income(page).fill('1,00,000');
  await income(page).press('Enter');
  await expect(page).toHaveURL(/#budget\?ready=1$/);
  expect((await store(page)).meta!.budgets[0].salary).toBe(100000);
});

test('TC-M1-104 / TC-M1-N11 invalid income keeps the value, focuses the field, writes no budget', async ({ page }) => {
  await openS3(page);
  for (const v of ['', '0', '-500', 'abc', '0.4']) {
    await income(page).fill(v);
    await show(page).click();
    await expect(page.getByRole('alert')).toHaveText('Enter your monthly income');
    await expect(income(page)).toHaveValue(v);
    await expect(income(page)).toBeFocused();
  }
  expect((await store(page)).meta!.budgets).toEqual([]);
  await expect(page).toHaveURL(/#welcome\/income$/);
});

test('TC-M1-110 / TC-M1-N12 #tracker during the income step → #welcome/income', async ({ page }) => {
  await openS3(page);
  for (const hash of ['/#tracker', '/#reports', '/#dashboard']) {
    await page.goto(hash);
    await expect(page).toHaveURL(/#welcome\/income$/);
    await expect(heading(page)).toBeVisible();
  }
});

test('TC-M1-106 another device finishes onboarding → the merge moves this device on, field still focused', async ({ page }) => {
  const drive = await openS3(page);
  await expect(income(page)).toBeFocused();
  const file = [...(drive.files as DriveFiles).values()][0];
  file.body = JSON.stringify({ ...META, profile: { ...ONBOARDED_PROFILE, sub: '1098', updatedAt: 9e12 } });
  await page.evaluate(() => window.dispatchEvent(new Event('online'))); // any sync trigger; nothing queued here
  await page.evaluate(async () => (await import(/* @vite-ignore */ '/src/store/sync.ts')).now());
  await expect(page).toHaveURL(/#dashboard$/);
  expect((await store(page)).meta!.budgets).toEqual([]);
});

test('TC-M1-111 / TC-M1-P11 "Not you? Sign out" on S3 → S1, boot sub null, language and theme kept, data kept', async ({ page }) => {
  await openS3(page);
  await page.getByRole('button', { name: 'Not you? Sign out' }).click();
  await expect(page).toHaveURL(/#login$/);
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
  expect(await boot(page)).toMatchObject({ sub: null, lang: 'en' });
  expect(['light', 'dark', 'auto']).toContain((await boot(page)).theme);
  expect(await dbNames(page)).toContain('paisaflow-1098');
});

test('TC-M1-115 saving the profile fails after the budget → S3 again, still one b-2026-12', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: any, key?: IDBValidKey) {
      if (value?.profile?.onboardedAt && !sessionStorage.getItem('failed')) { sessionStorage.setItem('failed', '1'); throw new Error('quota'); }
      return put.call(this, value, key);
    };
  });
  await openS3(page);
  await income(page).fill('50000');
  await show(page).click();
  await expect.poll(() => toasts(page)).toContain("Couldn't save. Try again.");
  await expect(income(page)).toHaveValue('50000');
  await page.reload();
  await expect(heading(page)).toBeVisible();
  await income(page).fill('50000');
  await show(page).click();
  await expect(page).toHaveURL(/#budget\?ready=1$/);
  expect((await store(page)).meta!.budgets.map((b) => b.id)).toEqual(['b-2026-12']);
});

test('TC-M1-103 seeded account: income step reached from a reload keeps the currency prefix', async ({ page }) => {
  await seed(page, { profile: PROFILE, prefs: { currency: '$', lang: 'en', theme: 'light', updatedAt: 5, deviceId: 'd-x' } }, {}, '#welcome/income');
  await expect(page.locator('.money b')).toHaveText('$');
  await expect(page.locator('.chip').first()).toHaveText('$20,000');
});
