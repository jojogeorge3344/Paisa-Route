// M6 S10 Types journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { openM6, store } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const form = (page: Page) => page.locator('#typeForm');
const row = (page: Page, id: string) => page.locator(`tr[data-id="${id}"]`);
async function open(page: Page, o: Parameters<typeof openM6>[2] = {}) {
  const drive = await openM6(page, '#settings/types', o);
  await expect(page.getByRole('heading', { name: 'Types', level: 2 })).toBeVisible();
  return drive;
}

test('TC-M6-107 TC-M6-P08 add Refund (Income) appears in S9', async ({ page }) => {
  await open(page);
  await expect(page.locator('.pill', { hasText: '5 types' })).toBeVisible();
  await form(page).getByLabel('Type name').fill('Refund');
  await form(page).getByLabel('Works as').selectOption('income');
  await form(page).getByRole('button', { name: 'Add type' }).click();
  await expect(page.getByText('Type added — pick it when you add a category')).toBeVisible();
  const t = (await store(page)).meta.types.find((x: { name: string }) => x.name === 'Refund');
  expect(t).toMatchObject({ kind: 'income', color: '#1240E0', deleted: false });
  expect(t.id).toMatch(/^t-[0-9a-f-]{36}$/);
  await expect(row(page, t.id)).toContainText('Income — money in');
  await page.goto('/#settings/categories');
  await expect(page.locator('#catForm').getByLabel('Type').locator('option', { hasText: 'Refund' })).toHaveCount(1);
});

test('TC-M6-N06 duplicate', async ({ page }) => {
  await open(page);
  await form(page).getByLabel('Type name').fill('EXPENSE');
  await form(page).getByRole('button', { name: 'Add type' }).click();
  await expect(page.getByText('That type already exists')).toBeVisible();
  expect((await store(page)).meta.types).toHaveLength(5);
});

test('TC-M6-N08 delete type in use', async ({ page }) => {
  await open(page);
  await row(page, 't-exp').getByRole('button', { name: 'Delete Expense' }).click();
  await expect(page.getByText('“Expense” · categories: 10 · change their type first')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await store(page)).meta.types.every((x: { deleted: boolean }) => !x.deleted)).toBe(true);
});

test('TC-M6-N07 last type', async ({ page }) => {
  await open(page, { withSeeds: false, meta: { types: [{ id: 't-exp', name: 'Expense', kind: 'expense', color: '#1240E0', ...live },
    { id: 't-inc', name: 'Income', kind: 'income', color: '#2F9E44', ...live, deleted: true }], categories: [] } });
  await row(page, 't-exp').getByRole('button', { name: 'Delete Expense' }).click();
  await expect(page.getByText('Keep at least one type')).toBeVisible();
});

test('TC-M6-107 delete unused type', async ({ page }) => {
  await open(page, { meta: { types: [{ id: 't-gift', name: 'Gift', kind: 'income', color: '#123456', ...live }] } });
  await row(page, 't-gift').getByRole('button', { name: 'Delete Gift' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete type “Gift”?');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Type deleted')).toBeVisible();
  await expect(row(page, 't-gift')).toHaveCount(0);
});

test('TC-M6-012 RF2 cascade reaches a year only on Drive', async ({ page }) => {
  const e25 = { id: 'e-25', date: '2025-03-01', typeId: 't-x', kind: 'expense', catId: 'c-x', amount: 500, note: '', fixedId: null, person: null, due: null,
    status: null, settledOn: null, updatedAt: 3, deviceId: 'd-old', deleted: false };
  await open(page, {
    meta: { types: [{ id: 't-x', name: 'Rent out', kind: 'expense', color: '#123456', ...live }],
      categories: [{ id: 'c-x', name: 'Flat', typeId: 't-x', kind: 'expense', grp: 'need', pct: 0, color: '#123456', ...live }] },
    driveFiles: { 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [e25] } },
  });
  // The boot pull lists Drive: 2025 becomes a known year, but its entries are not on this device yet.
  await expect.poll(() => page.evaluate(async () => {
    const l = await import(/* @vite-ignore */ '/src/store/local.ts');
    return [!!l.getDevice().fileIds['paisaflow-entries-2025.json'], !!l.getEntry('e-25')];
  })).toEqual([true, false]);
  await row(page, 't-x').getByRole('button', { name: 'Edit Rent out' }).click();
  await form(page).getByLabel('Works as').selectOption('payable');
  await form(page).getByRole('button', { name: 'Save type' }).click();
  await expect(page.getByText('Type saved')).toBeVisible();
  const { meta, entries } = await store(page);
  expect(meta.categories.find((c: { id: string }) => c.id === 'c-x')).toMatchObject({ kind: 'payable' });
  expect(entries.find((e: { id: string }) => e.id === 'e-25')).toMatchObject({ kind: 'payable', status: 'open' });
});
