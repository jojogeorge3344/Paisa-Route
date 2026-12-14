// M2 S4 journeys (M2 QA cases); Google and Drive faked (ADR-022), today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { captureToasts, openM6, store, toasts } from './seed.ts';

const rec = { updatedAt: 5, deviceId: 'd-x', deleted: false };
let n = 0;
const E = (date: string, catId: string, typeId: string, kind: string, amount: number, extra: object = {}) =>
  ({ id: 'e-' + ++n, date, catId, typeId, kind, amount, note: '', fixedId: null, person: null, due: null, status: null, settledOn: null, ...rec, ...extra });
const exp = (date: string, catId: string, amount: number, extra: object = {}) => E(date, catId, 't-exp', 'expense', amount, extra);
const salary = (date: string, amount: number) => E(date, 'c-salary', 't-inc', 'income', amount);
const rent = { id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 15000, day: 5, from: '2026-12', until: null, active: true, ...rec };
const DEC = () => [salary('2026-12-01', 50000), exp('2026-12-02', 'c-food', 7000), exp('2026-12-03', 'c-petrol', 2000),
  exp('2026-12-05', 'c-rent', 15000, { id: 'e-fix-f-1-2026-12', fixedId: 'f-1' })];

const open = (page: Page, entries: { date: string }[], meta: object = {}) => openM6(page, '#dashboard', { entries, meta });
const kpi = (page: Page, name: string) => page.locator(`[data-kpi="${name}"] .v`);
const chip = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('TC-M2-P01 TC-M2-001 default filter is the current month, on the real route', async ({ page }) => {
  await open(page, DEC());
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await expect(chip(page, 'Month')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue('2026-12');
  await expect(chip(page, 'All categories')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Type', { exact: true })).toHaveValue('all');
});

test('TC-M2-P02 TC-M2-101 switching month updates without a reload', async ({ page }) => {
  await open(page, [...DEC(), salary('2026-11-01', 40000)]);
  await expect(kpi(page, 'Income')).toHaveText('₹50,000');
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));
  await page.getByLabel('Month', { exact: true }).fill('2026-11');
  await expect(kpi(page, 'Income')).toHaveText('₹40,000');
  await expect(kpi(page, 'Spent')).toHaveText('₹0');
  expect(await page.evaluate(() => (window as unknown as { marker: number }).marker)).toBe(1);
});

test('TC-M2-N01 a reversed date range is swapped', async ({ page }) => {
  await open(page, DEC());
  await chip(page, 'Date range').click();
  await page.getByLabel('From', { exact: true }).fill('2026-12-20');
  await page.getByLabel('To', { exact: true }).fill('2026-12-05');
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2026-12-05');
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('2026-12-20');
  await expect(page.locator('[data-kpi="Spent"] .n')).toHaveText('5 Dec – 20 Dec');
});

test('TC-M2-P03 TC-M2-004 category chips filter the tiles', async ({ page }) => {
  await open(page, [...DEC(), exp('2026-12-04', 'c-shopping', 500)]);
  await chip(page, 'Food').click();
  await chip(page, 'Petrol').click();
  await expect(kpi(page, 'Spent')).toHaveText('₹9,000');
  await expect(kpi(page, 'Income')).toHaveText('₹0');
  await chip(page, 'All categories').click();
  await expect(kpi(page, 'Spent')).toHaveText('₹24,500');
});

test('TC-M2-P06 TC-M2-008 income, spent, saved and rate', async ({ page }) => {
  await open(page, DEC(), { fixed: [rent] });
  await expect(kpi(page, 'Income')).toHaveText('₹50,000');
  await expect(kpi(page, 'Spent')).toHaveText('₹24,000');
  await expect(kpi(page, 'Saved')).toHaveText('₹26,000');
  await expect(page.getByText('Savings rate 52%')).toBeVisible();
  await expect(page.locator('canvas[aria-label="Spending by category"]')).toBeVisible();
  await expect(page.getByText('Food: over budget')).toBeVisible();
});

test('TC-M2-P12 TC-M2-102 a new account loads sample data', async ({ page }) => {
  await captureToasts(page);
  await open(page, [], { budgets: [] });
  await expect(page.getByText('Your account has no data yet')).toBeVisible();
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect.poll(() => toasts(page)).toContain('Sample data loaded');
  await expect(page.getByText('Your account has no data yet')).toHaveCount(0);
  await expect(kpi(page, 'Income')).toHaveText('₹65,000');
  const s = await store(page);
  expect(new Set(s.entries.map((e: { date: string }) => e.date.slice(0, 7))).size).toBe(12);
});

test('TC-M2-N08 TC-M2-105 the dashboard has no edit controls', async ({ page }) => {
  await open(page, DEC());
  await expect(kpi(page, 'Income')).toHaveText('₹50,000');
  await expect(page.locator('main').getByRole('button', { name: /add|edit|delete|settle/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Load sample data' })).toHaveCount(0);
});

test('Safe rendering: a name with markup stays text (ADR-020)', async ({ page }) => {
  await open(page, [E('2026-12-01', 'c-hand-loan-given', 't-rcv', 'receivable', 500, { person: '<b>Ravi</b>', due: '2026-12-20', status: 'open' })]);
  await expect(page.locator('[data-loans="receivable"]')).toContainText('<b>Ravi</b>');
  await expect(page.locator('b', { hasText: /^Ravi$/ })).toHaveCount(0);
});

test('sign out from the dashboard: no uncaught error, the login heading takes focus', async ({ page }, info) => {
  await open(page, DEC());
  await expect(kpi(page, 'Income')).toHaveText('₹50,000');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('.side').getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/#login$/);
  await expect(page.locator('h1')).toBeFocused();
  expect(errors).toEqual([]);
});
