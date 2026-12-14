// M6 S8 Fixed monthly journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { openM6, captureToasts, toasts, store } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const fx = (p: object) => ({ id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: null, active: true, ...live, ...p });
const autoEntry = (p: object = {}) => ({ id: 'e-fix-f-1-2026-12', date: '2026-12-05', typeId: 't-exp', kind: 'expense', catId: 'c-rent', amount: 12000,
  note: 'House rent', fixedId: 'f-1', person: null, due: null, status: null, settledOn: null, ...live, ...p });

const form = (page: Page) => page.locator('#fixForm');
async function open(page: Page, o: Parameters<typeof openM6>[2] = {}) {
  await captureToasts(page);
  const drive = await openM6(page, '#settings/fixed', o);
  await expect(page.getByRole('heading', { name: 'Fixed monthly expenses' })).toBeVisible();
  return drive;
}
async function fill(page: Page, o: { name?: string; cat?: string; amount?: string; day?: string; from?: string; until?: string; active?: boolean }) {
  const f = form(page);
  if (o.name !== undefined) await f.getByLabel('Name').fill(o.name);
  if (o.cat) await f.getByLabel('Category').selectOption(o.cat);
  if (o.amount !== undefined) await f.getByLabel('Amount / month').fill(o.amount);
  if (o.day !== undefined) await f.getByLabel('Day of month').fill(o.day);
  if (o.from !== undefined) await f.getByLabel('Starts').fill(o.from);
  if (o.until !== undefined) await f.getByLabel('Ends (optional)').fill(o.until);
  if (o.active !== undefined) await f.getByLabel('Active (untick to pause)').setChecked(o.active);
}
const submit = (page: Page, name: 'Add fixed expense' | 'Save' = 'Add fixed expense') => form(page).getByRole('button', { name, exact: true }).click();
const row = (page: Page, name: string) => page.locator('.er', { hasText: name });

test('TC-M6-101 form defaults and empty list', async ({ page }) => {
  await open(page);
  await expect(page.getByText('No fixed expenses yet.')).toBeVisible();
  const f = form(page);
  await expect(f.getByLabel('Category')).toHaveValue('c-rent');
  await expect(f.getByLabel('Day of month')).toHaveValue('1');
  await expect(f.getByLabel('Starts')).toHaveValue('2026-12');
  await expect(f.getByLabel('Active (untick to pause)')).toBeChecked();
});

test('TC-M6-N01 text-box month inputs (Firefox, desktop Safari) save only YYYY-MM', async ({ page }) => {
  await open(page);
  await form(page).locator('input[type="month"]').evaluateAll((els) => els.forEach((el) => ((el as HTMLInputElement).type = 'text')));
  await fill(page, { name: 'Gym', amount: '1500', from: 'Dec 2026' });
  await submit(page);
  await expect(page.getByText('Fill in name, amount and start month')).toBeVisible();
  await fill(page, { from: '2026-12', until: '2026-13' });
  await submit(page);
  await expect(form(page).getByLabel('Ends (optional)')).toBeFocused();
  await expect(form(page).getByLabel('Ends (optional)')).toHaveValue('2026-13');
  expect((await store(page)).meta.fixed ?? []).toEqual([]);
});

test('TC-M6-101 TC-M6-P01 add posts this month', async ({ page }) => {
  const drive = await open(page);
  await fill(page, { name: 'House rent', cat: 'c-rent', amount: '12000', day: '5', from: '2026-12' });
  await submit(page);
  await expect(page.getByText('Saved · added to the tracker: 1')).toBeVisible();
  expect(await toasts(page)).toEqual(expect.arrayContaining(['Fixed expense added', 'Saved · added to the tracker: 1']));
  const { meta, entries } = await store(page);
  const f = meta.fixed.find((x: { name: string }) => x.name === 'House rent');
  expect(f.id).toMatch(/^f-[0-9a-f-]{36}$/);
  expect(entries).toEqual([expect.objectContaining({ id: `e-fix-${f.id}-2026-12`, date: '2026-12-05', amount: 12000, fixedId: f.id })]);
  await expect(row(page, 'House rent')).toContainText('24% of salary');
  await expect.poll(() => [...drive.files.values()].map((x) => x.name).sort(), { timeout: 10_000 })
    .toEqual(['paisaflow-entries-2026.json', 'paisaflow-meta.json']);
});

test('TC-M6-102 TC-M6-N03 paused posts nothing, resume posts', async ({ page }) => {
  await open(page);
  await fill(page, { name: 'Gym', amount: '1500', day: '5', active: false });
  await submit(page);
  await expect(page.getByText('Fixed expense added')).toBeVisible();
  await expect(row(page, 'Gym')).toContainText('Paused');
  expect((await store(page)).entries).toEqual([]);
  await row(page, 'Gym').getByRole('button', { name: 'Edit Gym' }).click();
  await expect(form(page).getByRole('heading', { name: 'Edit fixed expense' })).toBeVisible();
  await fill(page, { active: true });
  await submit(page, 'Save');
  await expect(page.getByText('Saved · added to the tracker: 1')).toBeVisible();
  expect(await toasts(page)).toContain('Fixed expense saved — future months use the new amount');
  expect((await store(page)).entries).toHaveLength(1);
});

test('TC-M6-103 TC-M6-P02 edit amount keeps posted entry', async ({ page }) => {
  await open(page, { meta: { fixed: [fx({})] }, entries: [autoEntry()] });
  await row(page, 'House rent').getByRole('button', { name: 'Edit House rent' }).click();
  await fill(page, { amount: '13000' });
  await submit(page, 'Save');
  await expect(page.getByText('Fixed expense saved — future months use the new amount')).toBeVisible();
  await expect(row(page, 'House rent')).toContainText('₹13,000');
  const { entries } = await store(page);
  expect(entries).toEqual([expect.objectContaining({ id: 'e-fix-f-1-2026-12', amount: 12000 })]);
  expect((await toasts(page)).some((s) => s.includes('added to the tracker'))).toBe(false);
  await page.goto('/#budget');
  await page.getByLabel('Month', { exact: true }).fill('2027-01');
  await expect(page.locator('.alloc').first()).toContainText('₹13,000');
});

test('TC-M6-104 TC-M6-P04 delete keeps posted entry', async ({ page }) => {
  await open(page, { meta: { fixed: [fx({})] }, entries: [autoEntry()] });
  await row(page, 'House rent').getByRole('button', { name: 'Delete House rent' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete “House rent”? Entries already added stay in your history; no new ones will be added.');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Fixed expense deleted')).toBeVisible();
  await expect(page.getByText('No fixed expenses yet.')).toBeVisible();
  const { meta, entries } = await store(page);
  expect(meta.fixed).toEqual([expect.objectContaining({ id: 'f-1', deleted: true })]);
  expect(entries).toEqual([expect.objectContaining({ id: 'e-fix-f-1-2026-12', deleted: false })]);
});

test('TC-M6-105 total uses fixedFor', async ({ page }) => {
  await open(page, { meta: { fixed: [fx({}), fx({ id: 'f-2', name: 'Car EMI', amount: 9500, from: '2027-01' }), fx({ id: 'f-3', name: 'Gym', amount: 3000, active: false })] },
    entries: [autoEntry()] });
  await expect(page.locator('[data-total]')).toContainText('₹12,000 · 24% of salary');
  await expect(row(page, 'House rent')).toContainText('24% of salary');
  await expect(row(page, 'Car EMI')).toContainText('19% of salary');
});

test('TC-M6-119 re-save never re-posts a tombstoned auto entry', async ({ page }) => {
  await open(page, { meta: { fixed: [fx({})] }, entries: [autoEntry({ deleted: true, updatedAt: 9 })] });
  await row(page, 'House rent').getByRole('button', { name: 'Edit House rent' }).click();
  await submit(page, 'Save');
  await expect(page.getByText('Fixed expense saved — future months use the new amount')).toBeVisible();
  await page.waitForTimeout(300);
  expect((await store(page)).entries).toEqual([expect.objectContaining({ id: 'e-fix-f-1-2026-12', deleted: true })]);
  expect((await toasts(page)).some((s) => s.includes('added to the tracker'))).toBe(false);
});

test('TC-M6-N01 TC-M6-N02 TC-M6-P03 messages and clean-up via the form', async ({ page }) => {
  await open(page);
  await fill(page, { name: '', amount: '500' });
  await submit(page);
  await expect(page.getByText('Fill in name, amount and start month')).toBeVisible();
  await fill(page, { name: 'Car EMI', amount: '0' });
  await submit(page);
  await expect(page.getByText('Fill in name, amount and start month')).toBeVisible();
  await expect(form(page).getByLabel('Name')).toHaveValue('Car EMI'); // typed values kept
  await fill(page, { amount: '9500', until: '2026-11' });
  await submit(page);
  await expect(page.getByText('End month is before the start month')).toBeVisible();
  expect((await store(page)).meta.fixed).toEqual([]);
  await fill(page, { name: '  Car EMI  ', cat: 'c-loan-emi', amount: '9500.6', day: '45', until: '' });
  await submit(page);
  await expect(row(page, 'Car EMI')).toContainText('₹9,501');
  await expect(row(page, 'Car EMI')).toContainText('day 31');
  expect((await store(page)).meta.fixed).toEqual([expect.objectContaining({ name: 'Car EMI', amount: 9501, day: 31, until: null })]);
});
