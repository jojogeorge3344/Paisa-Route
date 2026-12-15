// M6 S11 Preferences journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { openM6, store } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
async function open(page: Page, o: Parameters<typeof openM6>[2] = {}) {
  const drive = await openM6(page, '#settings/prefs', o);
  await expect(page.getByRole('heading', { name: 'Preferences', level: 1 })).toBeVisible();
  return drive;
}

test('TC-M6-116 TC-M6-P13 load sample data on an empty account', async ({ page }) => {
  const tomb = { id: 'old', date: '2026-12-02', typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 100, note: '', ...live, deleted: true };
  await open(page, { entries: [tomb] });
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect(page.getByText('Sample data loaded into your account')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load sample data' })).toHaveCount(0);
  const { meta, entries } = await store(page);
  expect(meta.fixed.map((f: { name: string }) => f.name)).toEqual(['House rent', 'Car loan EMI']);
  expect(entries.filter((e: { deleted: boolean }) => !e.deleted).length).toBeGreaterThan(10);
  expect(entries.find((e: { id: string }) => e.id === 'old')).toEqual(tomb); // untouched
});

test('TC-M6-116 sample data hidden when the account has data', async ({ page }) => {
  await open(page, { meta: { fixed: [{ id: 'f-1', name: 'Gym', catId: 'c-rent', amount: 100, day: 1, from: '2026-12', until: null, active: false, ...live }] } });
  await expect(page.getByRole('heading', { name: 'Your account data' }).or(page.getByText('Your account data'))).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load sample data' })).toHaveCount(0);
});

test('TC-M6-118 TC-M6-P12 theme, currency, compact sidebar', async ({ page }) => {
  await open(page, { meta: { fixed: [{ id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: null, active: true, ...live }] } });
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Currency symbol').selectOption('$');
  await page.getByLabel('Compact sidebar').check();
  await expect.poll(async () => (await store(page)).meta.prefs).toMatchObject({ theme: 'dark', currency: '$', miniSidebar: true });
  expect((await store(page)).meta.prefs.updatedAt).toBeGreaterThan(5);
  if ((page.viewportSize()?.width ?? 0) >= 900) await expect(page.locator('aside.side')).toHaveClass(/mini/);
  await page.goto('/#settings/fixed');
  await expect(page.locator('.er', { hasText: 'House rent' })).toContainText('$12,000');
});

test('TC-M6-118 profile card and Edit details', async ({ page }) => {
  await open(page);
  const card = page.locator('[data-profile]');
  await expect(card).toContainText('Tester One');
  await expect(card).toContainText('tester@example.com');
  await expect(card).toContainText('+91 9876543210');
  await card.getByRole('button', { name: 'Edit details' }).click();
  await expect(page).toHaveURL(/#settings\/details$/);
});

test('sample data refused while a year on Drive cannot be downloaded', async ({ page }) => {
  await open(page, { driveFiles: { 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [] } } });
  await page.route(/\/drive\/v3\/files\/f1\?/, (r) => r.fulfill({ status: 500, json: {} }));
  await expect.poll(() => page.evaluate(async () => (await import('/src/store/local.ts' as string)).getDevice().fileIds)).toHaveProperty(['paisaflow-entries-2025.json']);
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect(page.getByText("Couldn't reach Google Drive to check for your data.")).toBeVisible();
  const { meta, entries } = await store(page);
  expect(meta.fixed).toEqual([]);
  expect(entries).toEqual([]);
});
