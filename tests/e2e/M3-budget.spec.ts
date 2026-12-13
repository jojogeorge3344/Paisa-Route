// M3 S5 Budget Planner journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { seed, ONBOARDED_PROFILE } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const cat = (id: string, name: string, kind: string, grp: string | null, pct: number) =>
  ({ id, name, typeId: kind === 'income' ? 't-inc' : 't-exp', kind, grp, pct, color: '#4C6EF5', ...live });
const META = {
  profile: ONBOARDED_PROFILE,
  prefs: { lang: 'en', theme: 'light', currency: '₹', miniSidebar: false, updatedAt: 5, deviceId: 'd-x' },
  types: [{ id: 't-exp', name: 'Expense', kind: 'expense', ...live }, { id: 't-inc', name: 'Income', kind: 'income', ...live }],
  categories: [cat('c-rent', 'Rent', 'expense', 'need', 0), cat('c-food', 'Food', 'expense', 'need', 18),
    cat('c-shopping', 'Shopping', 'expense', 'want', 42), cat('c-sip', 'SIP', 'saving', 'save', 40), cat('c-salary', 'Salary', 'income', null, 0)],
  fixed: [{ id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 15000, day: 5, from: '2026-01', until: null, active: true, ...live }],
  budgets: [],
};
const exp = (id: string, catId: string, amount: number, date: string, fixedId: string | null = null) =>
  ({ id, date, typeId: 't-exp', kind: 'expense', catId, amount, fixedId, ...live });

async function openBudget(page: Page, entries: object[] = [], hash = '#budget', meta: object = META) {
  await page.clock.setFixedTime(new Date('2026-12-13T10:00:00'));
  const drive = await seed(page, meta, { 2026: entries }, hash);
  await expect(page.getByRole('heading', { name: 'Budget Planner' })).toBeVisible();
  return drive;
}
const card = (page: Page, name: string) => page.locator('.al', { has: page.getByText(name, { exact: true }) });
const flexible = (page: Page) => page.locator('.hstats > div', { hasText: 'Flexible money' }).locator('b');

test('TC-M3-P01 worked example', async ({ page }) => {
  await openBudget(page);
  await expect(flexible(page)).toHaveText('₹35,000');
  await expect(page.getByRole('heading', { name: 'Flexible money split · ₹35,000' })).toBeVisible();
  await expect(card(page, 'Food')).toContainText('₹6,300');
  await expect(card(page, 'Food')).toContainText('₹203/day');
  await expect(card(page, 'SIP')).toContainText('₹14,000');
  await expect(card(page, 'SIP')).toContainText('Move this on salary day — pay yourself first.');
});

test('TC-M3-P06 default split adds up to 100%', async ({ page }) => {
  await openBudget(page);
  const check = page.getByText('Flexible split adds up to 100%');
  await expect(check).toBeVisible();
  await expect(check).toHaveAttribute('aria-live', 'polite');
});

test('TC-M3-N05 over budget shows the overspend in red', async ({ page }) => {
  await openBudget(page, [exp('e1', 'c-food', 7000, '2026-12-10')]);
  const over = card(page, 'Food').getByText('₹700 over · spent ₹7,000');
  await expect(over).toBeVisible();
  await expect(over).toHaveClass(/rd/);
});

test('TC-M3-P07 auto-posted rent is Paid and not over budget', async ({ page }) => {
  await openBudget(page, [exp('e-fix-f-1-2026-12', 'c-rent', 15000, '2026-12-05', 'f-1'), exp('e1', 'c-food', 7000, '2026-12-10')]);
  const row = page.locator('.al', { hasText: 'House rent' });
  await expect(row.locator('.pill')).toHaveText('Paid');
  await expect(page.getByText(/over · spent/)).toHaveCount(1);
  await expect(card(page, 'Food').getByText(/over · spent/)).toBeVisible();
});

test('TC-M3-P07 fixed cost not yet posted is Upcoming', async ({ page }) => {
  await openBudget(page);
  await expect(page.locator('.al', { hasText: 'House rent' }).locator('.pill')).toHaveText('Upcoming');
});

test('Fixed every month empty state; user text is escaped (ADR-020)', async ({ page }) => {
  await openBudget(page, [], '#budget', { ...META, fixed: [],
    categories: META.categories.map((c) => (c.id === 'c-food' ? { ...c, name: '<img src=x onerror=alert(1)>' } : c)) });
  await expect(page.getByText('No fixed expenses yet. Add rent, EMIs or subscriptions in Settings.')).toBeVisible();
  await expect(page.getByText('<img src=x onerror=alert(1)>', { exact: true })).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(0);
});

const salary = (page: Page) => page.locator('#salary');
const pct = (page: Page, name: string) => page.getByLabel(`${name} percent`);

test('TC-M3-N03 split not 100% shows the real total', async ({ page }) => {
  await openBudget(page);
  await pct(page, 'Food').fill('13');
  await expect(page.getByText('Flexible split adds up to 95% — make it 100%')).toBeVisible();
});

test('TC-M3-N04 % is clamped to 0–100', async ({ page }) => {
  await openBudget(page);
  await pct(page, 'Food').fill('140');
  await pct(page, 'Food').blur();
  await expect(pct(page, 'Food')).toHaveValue('100');
  await expect(card(page, 'Food')).toContainText('₹35,000');
  await pct(page, 'Food').fill('-5');
  await pct(page, 'Food').blur();
  await expect(pct(page, 'Food')).toHaveValue('0');
});

test('TC-M3-N07 non-numeric or negative salary counts as 0, normalised on blur', async ({ page }) => {
  await openBudget(page);
  for (const bad of ['abc', '-100']) {
    await salary(page).fill(bad);
    await expect(flexible(page)).toHaveText('₹0');
    await salary(page).blur();
    await expect(salary(page)).toHaveValue('0');
    await salary(page).fill('50000');
    await expect(flexible(page)).toHaveText('₹35,000');
  }
});

test('TC-M3-P14 salary recalculates 450 ms after the last key, cursor kept', async ({ page }) => {
  await openBudget(page);
  await salary(page).selectText();
  await salary(page).pressSequentially('60000', { delay: 50 });
  await expect(flexible(page)).toHaveText('₹35,000'); // still the old value right after typing
  await expect(salary(page)).toHaveJSProperty('selectionStart', 5);
  await expect(flexible(page)).toHaveText('₹45,000');
  await expect(salary(page)).toHaveJSProperty('selectionStart', 5);
});

test('TC-M3-N06 changing month discards unsaved edits', async ({ page }) => {
  await openBudget(page);
  await salary(page).fill('70000');
  await salary(page).blur();
  await expect(flexible(page)).toHaveText('₹55,000');
  await page.getByLabel('Month', { exact: true }).fill('2026-11');
  await expect(page.getByText('November 2026 ·')).toBeVisible();
  await page.getByLabel('Month', { exact: true }).fill('2026-12');
  await expect(salary(page)).toHaveValue('50000');
  await expect(flexible(page)).toHaveText('₹35,000');
});
