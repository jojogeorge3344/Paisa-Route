// M6 S9 Categories journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { openM6, store } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const ent = (id: string, catId: string, p: object = {}) => ({ id, date: '2026-12-10', typeId: 't-exp', kind: 'expense', catId, amount: 100, note: 'n-' + id,
  fixedId: null, person: null, due: null, status: null, settledOn: null, ...live, ...p });

const form = (page: Page) => page.locator('#catForm');
async function open(page: Page, o: Parameters<typeof openM6>[2] = {}) {
  const drive = await openM6(page, '#settings/categories', o);
  await expect(page.getByRole('heading', { name: 'Categories', level: 2 })).toBeVisible();
  return drive;
}
async function fill(page: Page, o: { name?: string; type?: string; grp?: string; pct?: string; color?: string }) {
  const f = form(page);
  if (o.name !== undefined) await f.getByLabel('Name').fill(o.name);
  if (o.type) await f.getByLabel('Type').selectOption(o.type);
  if (o.grp !== undefined) await f.getByLabel('Group').selectOption(o.grp);
  if (o.pct !== undefined) await f.getByLabel('Split %').fill(o.pct);
  if (o.color) await f.getByLabel('Colour').fill(o.color);
}
const catOf = async (page: Page, name: string) => (await store(page)).meta.categories.find((c: { name: string }) => c.name === name);
const row = (page: Page, id: string) => page.locator(`tr[data-id="${id}"]`);

test('TC-M6-107 TC-M6-P05 add Gym → split 105% red', async ({ page }) => {
  await open(page);
  await expect(page.locator('.pill', { hasText: 'Split total 100%' })).toHaveClass(/p-g/);
  await fill(page, { name: 'Gym', type: 't-exp', grp: 'want', pct: '5', color: '#123456' });
  await form(page).getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByText('Category added')).toBeVisible();
  const gym = await catOf(page, 'Gym');
  expect(gym).toMatchObject({ typeId: 't-exp', kind: 'expense', grp: 'want', pct: 5, color: '#123456', deleted: false });
  expect(gym.id).toMatch(/^c-[0-9a-f-]{36}$/);
  await expect(page.locator('.pill', { hasText: 'Split total 105%' })).toHaveClass(/p-r/);
});

test('TC-M6-N04 TC-M6-P06 duplicate and self-save', async ({ page }) => {
  await open(page);
  await fill(page, { name: '  food ' });
  await form(page).getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByText('That category already exists')).toBeVisible();
  await expect(form(page).getByLabel('Name')).toHaveValue('  food ');
  await row(page, 'c-food').getByRole('button', { name: 'Edit Food' }).click();
  await form(page).getByRole('button', { name: 'Save category' }).click();
  await expect(page.getByText('Category saved')).toBeVisible();
  expect((await store(page)).meta.categories.filter((c: { name: string }) => c.name === 'Food')).toHaveLength(1);
});

test('TC-M6-N05 split clamps', async ({ page }) => {
  await open(page);
  await fill(page, { name: 'Gym', pct: '140' });
  await form(page).getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByText('Category added')).toBeVisible();
  expect(await catOf(page, 'Gym')).toMatchObject({ pct: 100, grp: 'need' });
  const id = (await catOf(page, 'Gym')).id;
  await row(page, id).getByRole('button', { name: 'Edit Gym' }).click();
  await fill(page, { pct: '-5' });
  await form(page).getByRole('button', { name: 'Save category' }).click();
  await expect(page.getByText('Category saved')).toBeVisible();
  expect(await catOf(page, 'Gym')).toMatchObject({ pct: 0 });
});

test('TC-M6-106 TC-M6-P07 delete in-use category', async ({ page }) => {
  await open(page, { entries: [1, 2, 3, 4].map((i) => ent('s' + i, 'c-shopping')) });
  await row(page, 'c-shopping').getByRole('button', { name: 'Delete Shopping' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete category “Shopping”? Entries using it will show as “Uncategorised”.');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Category deleted')).toBeVisible();
  await expect(row(page, 'c-shopping')).toHaveCount(0);
  expect(await catOf(page, 'Shopping')).toMatchObject({ deleted: true });
  await page.goto('/#tracker');
  await expect(page.locator('.er[data-id^="s"]').filter({ hasText: 'Uncategorised' })).toHaveCount(4);
});

test('TC-M6-106 delete unused category has no Uncategorised note', async ({ page }) => {
  await open(page);
  await row(page, 'c-petrol').getByRole('button', { name: 'Delete Petrol' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete category “Petrol”?');
  await expect(page.getByRole('dialog')).not.toContainText('Uncategorised');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(row(page, 'c-petrol')).toHaveCount(1);
});

test('TC-M6-N05 group None only for non expense/saving', async ({ page }) => {
  await open(page);
  const grp = form(page).getByLabel('Group');
  await expect(grp.locator('option', { hasText: 'None' })).toHaveCount(0);
  await form(page).getByLabel('Type').selectOption('t-inc');
  await expect(grp.locator('option', { hasText: 'None' })).toHaveCount(1);
  await expect(grp).toHaveValue('');
  await expect(form(page).getByLabel('Split %')).toHaveCount(0);
  await form(page).getByLabel('Type').selectOption('t-exp');
  await expect(grp.locator('option', { hasText: 'None' })).toHaveCount(0);
  await expect(grp).toHaveValue('need');
});

test('TC-M6-107 type filter chips', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: 'All types' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Expense · 10' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  await page.getByRole('button', { name: 'Income · 2' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'All types' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(16);
});

test('TC-M6-013 save cascades type to its entries', async ({ page }) => {
  await open(page, { entries: [ent('a', 'c-food'), ent('b', 'c-rent')] });
  await row(page, 'c-food').getByRole('button', { name: 'Edit Food' }).click();
  await fill(page, { type: 't-inc' });
  await form(page).getByRole('button', { name: 'Save category' }).click();
  await expect(page.getByText('Category saved')).toBeVisible();
  const { entries } = await store(page);
  expect(entries.find((e: { id: string }) => e.id === 'a')).toMatchObject({ typeId: 't-inc', kind: 'income' });
  expect(entries.find((e: { id: string }) => e.id === 'b')).toMatchObject({ typeId: 't-exp', kind: 'expense', updatedAt: 1 });
});
