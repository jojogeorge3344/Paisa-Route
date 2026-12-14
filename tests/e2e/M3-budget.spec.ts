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
  // Day 20 > today: since M4 the app auto-posts due fixed costs at boot (postDue), so a day-5 rent would already be Paid.
  await openBudget(page, [], '#budget', { ...META, fixed: [{ ...META.fixed[0], day: 20 }] });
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

test('TC-M3-P14 TC-M3-201 (part) salary recalculates 450 ms after the last key, cursor kept', async ({ page }) => {
  await openBudget(page);
  await salary(page).selectText();
  await salary(page).pressSequentially('60000', { delay: 50 });
  await expect(flexible(page)).toHaveText('₹35,000'); // still the old value right after typing
  await expect(salary(page)).toHaveJSProperty('selectionStart', 5);
  await expect(flexible(page)).toHaveText('₹45,000');
  await expect(salary(page)).toHaveJSProperty('selectionStart', 5);
});

test('TC-M3-N06 TC-M3-104 changing month discards unsaved edits', async ({ page }) => {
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

const LOCAL = '/src/store/local.ts';
test('M3-LLD §4 Month picker: text-box input (Firefox, desktop Safari) takes only YYYY-MM', async ({ page }) => {
  await openBudget(page);
  const month = page.locator('input[type="month"]');
  await month.evaluate((el) => ((el as HTMLInputElement).type = 'text'));
  const box = page.getByLabel('Month', { exact: true });
  for (const bad of ['2026-13', '2026-00', 'Dec 2026']) {
    await box.fill(bad);
    await box.blur();
    await expect(box).toHaveValue('2026-12');
  }
  await box.fill('2026-11');
  await box.blur();
  await expect(box).toHaveValue('2026-11');
});

const budgets = (page: Page) => page.evaluate(async (p) => (await import(/* @vite-ignore */ p)).getMeta().budgets, LOCAL);

test('TC-M3-P08 TC-M3-101 Save plan writes b-2026-12 and queues meta for Drive', async ({ page }) => {
  await openBudget(page);
  await expect(page.getByText('Saved plan', { exact: true })).toHaveCount(0);
  // Drive unreachable: else a boot sync still running uploads the plan and empties the outbox before it is read.
  await page.route('https://www.googleapis.com/{drive,upload}/**', (r) => r.abort());
  await salary(page).fill('60000');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.locator('#toast')).toHaveText('Budget plan saved for December 2026');
  await expect(page.getByText('Saved plan', { exact: true })).toBeVisible();
  const outbox = await page.evaluate(async (p) => (await import(/* @vite-ignore */ p)).outboxFiles(), LOCAL);
  expect(outbox.map((o: { file: string }) => o.file)).toContain('paisaflow-meta.json');
  expect(await budgets(page)).toEqual([expect.objectContaining({ id: 'b-2026-12', ym: '2026-12', salary: 60000,
    w: { 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 }, deleted: false })]);
  await expect(salary(page)).toHaveValue('60000');
});

test('TC-M3-015 a row saved at 0% stays and can be raised again', async ({ page }) => {
  await openBudget(page);
  await pct(page, 'Food').fill('0');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.locator('#toast')).toHaveText('Budget plan saved for December 2026');
  await page.reload();
  await expect(pct(page, 'Food')).toHaveValue('0');
  await expect(pct(page, 'Rent')).toHaveCount(0); // default 0, never saved: still hidden
  await pct(page, 'Food').fill('18');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.locator('#toast')).toHaveText('Budget plan saved for December 2026');
  expect((await budgets(page))[0].w).toEqual({ 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 });
});

test('TC-M3-P09 TC-M3-102 another month has no saved plan', async ({ page }) => {
  await openBudget(page);
  await salary(page).fill('60000');
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByText('Saved plan', { exact: true })).toBeVisible();
  await page.getByLabel('Month', { exact: true }).fill('2026-11');
  await expect(salary(page)).toHaveValue('50000');
  await expect(page.getByText('Saved plan', { exact: true })).toHaveCount(0);
  expect((await budgets(page)).map((b: { id: string }) => b.id)).toEqual(['b-2026-12']);
});

test('TC-M3-P10 TC-M3-103 Reset to ₹0 restores default % and salary 0', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await openBudget(page);
  await pct(page, 'Food').fill('25');
  await page.getByRole('button', { name: 'Reset to ₹0' }).click();
  await expect(page.locator('#toast')).toHaveText('Budget reset to ₹0 — enter your salary');
  await expect(salary(page)).toHaveValue('0');
  await expect(pct(page, 'Food')).toHaveValue('18');
  await expect(flexible(page)).toHaveText('₹0');
  expect(await budgets(page)).toEqual([expect.objectContaining({ id: 'b-2026-12', salary: 0, w: { 'c-food': 18, 'c-shopping': 42, 'c-sip': 40 } })]);
  expect(errors).toEqual([]);
});

test('LLD §5 save failure keeps the draft and shows "Couldn\'t save. Try again."', async ({ page }) => {
  await openBudget(page);
  await salary(page).fill('60000');
  await page.evaluate(() => { IDBDatabase.prototype.transaction = () => { throw new Error('quota'); }; });
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.locator('#toast')).toHaveText("Couldn't save. Try again.");
  await expect(salary(page)).toHaveValue('60000');
  await expect(page.getByText('Saved plan', { exact: true })).toHaveCount(0);
});

const ready = (page: Page) => page.getByText('Your budget plan is ready');

test('TC-M3-105 ready card shows only with ready=1', async ({ page }) => {
  await openBudget(page, [], '#budget?ready=1');
  await expect(ready(page)).toBeVisible();
  await expect(page.locator('.card', { has: ready(page) })).toContainText('₹50,000');
  await page.goto('/#budget');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Budget Planner' })).toBeVisible();
  await expect(ready(page)).toHaveCount(0);
});

test('TC-M3-P11 TC-M3-106 Add rent / EMI opens Settings › Fixed monthly; card stays dismissed', async ({ page }) => {
  await openBudget(page, [], '#budget?ready=1');
  await page.getByRole('button', { name: 'Add rent / EMI' }).click();
  await expect(page).toHaveURL(/#settings\/fixed$/);
  await page.evaluate(() => { location.hash = '#budget?ready=1'; });
  await expect(page.getByRole('heading', { name: 'Budget Planner' })).toBeVisible();
  await expect(ready(page)).toHaveCount(0);
});

test('BUD-10 Got it dismisses the ready card', async ({ page }) => {
  await openBudget(page, [], '#budget?ready=1');
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(ready(page)).toHaveCount(0);
});

test('BUD-10 Manage fixed expenses opens Settings › Fixed monthly', async ({ page }) => {
  await openBudget(page);
  await page.getByRole('button', { name: 'Manage fixed expenses' }).click();
  await expect(page).toHaveURL(/#settings\/fixed$/);
});
