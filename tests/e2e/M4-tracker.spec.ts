// M4 S6 Financial Tracker journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { seed, ONBOARDED_PROFILE } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const type = (id: string, name: string, kind: string) => ({ id, name, kind, ...live });
const cat = (id: string, name: string, typeId: string, kind: string) => ({ id, name, typeId, kind, color: '#4C6EF5', ...live });
const META = {
  profile: ONBOARDED_PROFILE,
  prefs: { lang: 'en', theme: 'light', currency: '₹', miniSidebar: false, updatedAt: 5, deviceId: 'd-x' },
  types: [type('t-exp', 'Expense', 'expense'), type('t-inc', 'Income', 'income'), type('t-rcv', 'To receive', 'receivable'),
    type('t-pay', 'To pay', 'payable'), type('t-sav', 'Saving', 'saving')], // t-sav has no category (N02, N07)
  categories: [cat('c-food', 'Food', 't-exp', 'expense'), cat('c-rent', 'Rent', 't-exp', 'expense'), cat('c-salary', 'Salary', 't-inc', 'income'),
    cat('c-hand-loan-given', 'Hand loan given', 't-rcv', 'receivable'), cat('c-borrowed', 'Borrowed', 't-pay', 'payable')],
  fixed: [] as object[],
  budgets: [],
};
type E = Record<string, unknown> & { id: string };
const ent = (p: E) => ({ date: '2026-12-10', typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 100, note: '', fixedId: null,
  person: null, due: null, status: null, settledOn: null, ...live, ...p });

async function openTracker(page: Page, entries: object[] = [], meta: object = META) {
  await page.clock.setFixedTime(new Date(2026, 11, 13, 10)); // before seed(): boot runs postDue
  const byYear: Record<number, object[]> = {};
  for (const e of entries as { date: string }[]) (byYear[+e.date.slice(0, 4)] ??= []).push(e);
  const drive = await seed(page, meta, byYear, '#tracker');
  await expect(page.getByRole('heading', { name: 'Financial Tracker' })).toBeVisible();
  return drive;
}
const form = (page: Page) => page.locator('#entryForm');
const total = (page: Page, label: string) => page.locator(`[data-total="${label}"] .v`);
const row = (page: Page, id: string) => page.locator(`.er[data-id="${id}"]`);
const toastText = (page: Page, text: string) => page.getByText(text, { exact: true });
// Read the app's own store module (same instance as the app, as seed.ts does).
const stored = (page: Page) => page.evaluate(async () => {
  const local = await import(/* @vite-ignore */ '/src/store/local.ts');
  return { all: local.entriesBetween('0000-01-01', '9999-12-31'), outbox: (await local.outboxFiles()).map((o: { file: string }) => o.file) };
});
const getStored = (page: Page, id: string) => page.evaluate(async (id) => {
  const local = await import(/* @vite-ignore */ '/src/store/local.ts');
  return local.getEntry(id) ?? null;
}, id);

async function fill(page: Page, o: { type?: string; date?: string; cat?: string; person?: string; due?: string; note?: string; amount?: string }) {
  const f = form(page);
  if (o.type) await f.getByLabel('Type').selectOption(o.type);
  if (o.date !== undefined) await f.getByLabel('Date', { exact: true }).fill(o.date);
  if (o.cat) await f.getByLabel('Category').selectOption(o.cat);
  if (o.person !== undefined) await f.getByLabel(/Who owes you|Whom you owe/).fill(o.person);
  if (o.due !== undefined) await f.getByLabel('Due date').fill(o.due);
  if (o.note !== undefined) await f.getByLabel('Note').fill(o.note);
  if (o.amount !== undefined) await f.getByLabel('Amount (₹)').fill(o.amount);
}
const add = (page: Page) => form(page).getByRole('button', { name: 'Add entry' }).click();

test('TC-M4-101 TC-M4-P01 add expense', async ({ page }) => {
  await openTracker(page);
  await page.locator('.cal').getByRole('button', { name: '10', exact: true }).click();
  await fill(page, { cat: 'c-food', amount: '450', note: ' Dinner ' });
  await add(page);
  await expect(toastText(page, 'Entry added')).toBeVisible();
  await expect(page.getByText('10 Dec · Thu')).toBeVisible();
  const s = await stored(page);
  const e = s.all.find((x: { amount: number }) => x.amount === 450)!;
  expect(e).toMatchObject({ date: '2026-12-10', kind: 'expense', catId: 'c-food', note: 'Dinner' });
  expect(e.updatedAt).toBeGreaterThan(0);
  expect(s.outbox).toContain('paisaflow-entries-2026.json');
  await expect(row(page, e.id)).toContainText('Dinner');
  await expect(row(page, e.id)).toHaveClass(/erh/);
  await expect(total(page, 'Spent')).toHaveText('₹450');
  await expect(form(page).getByLabel('Amount (₹)')).toHaveValue(''); // form resets
});

test('TC-M4-P02 add a To receive loan', async ({ page }) => {
  await openTracker(page);
  await fill(page, { type: 't-rcv', person: 'Ravi', due: '2026-12-20', amount: '2000' });
  await add(page);
  await expect(toastText(page, 'Entry added')).toBeVisible();
  await expect(page.locator('.er', { hasText: 'Ravi' }).first()).toContainText('due 20 Dec');
  await expect(total(page, 'To receive')).toHaveText('₹2,000');
});

test('TC-M4-P03 Income type lists only income categories', async ({ page }) => {
  await openTracker(page);
  await fill(page, { type: 't-inc' });
  await expect(form(page).getByLabel('Category').locator('option')).toHaveText(['Salary']);
  await expect(form(page).getByLabel('Category')).toHaveValue('c-salary');
});

test('TC-M4-P04 a 120-character note is added', async ({ page }) => {
  await openTracker(page);
  await fill(page, { note: 'n'.repeat(120), amount: '99' });
  await add(page);
  await expect(toastText(page, 'Entry added')).toBeVisible();
  expect((await stored(page)).all.some((e: { note: string }) => e.note === 'n'.repeat(120))).toBe(true);
});

const invalid: [string, string, Parameters<typeof fill>[1], string][] = [
  ['TC-M4-N01', 'Enter an amount', { amount: '0' }, 'f-amount'],
  ['TC-M4-N01', 'Enter an amount', { amount: '12.5' }, 'f-amount'],
  ['TC-M4-N01', 'Enter an amount', { amount: '-5' }, 'f-amount'],
  ['TC-M4-N01', 'Enter an amount', { amount: '' }, 'f-amount'],
  ['TC-M4-N02', 'Pick a category', { type: 't-sav', amount: '10' }, 'f-cat'],
  ['TC-M4-N04', 'Pick a date', { date: '', amount: '10' }, 'f-date'],
  ['TC-M4-N05', 'Enter a name', { type: 't-rcv', person: '  ', amount: '10' }, 'f-person'],
  ['TC-M4-N07', 'Pick a category', { type: 't-sav', amount: '' }, 'f-cat'],
];
for (const [id, msg, input, field] of invalid) {
  test(`${id} "${msg}" for ${JSON.stringify(input)}: toast, focus, input kept, nothing saved`, async ({ page }) => {
    await openTracker(page);
    await fill(page, { note: 'keep me', ...input });
    await add(page);
    await expect(toastText(page, msg)).toBeVisible();
    await expect(page.locator('#' + field)).toBeFocused();
    await expect(form(page).getByLabel('Note')).toHaveValue('keep me');
    expect((await stored(page)).all).toHaveLength(0);
  });
}

test('TC-M4-N06 note over 120 characters is refused', async ({ page }) => {
  await openTracker(page);
  await fill(page, { amount: '10' });
  // maxlength stops typing past 120, so set 121 characters the way a paste or script could.
  await page.locator('#f-note').evaluate((el: HTMLInputElement) => { el.value = 'x'.repeat(121); el.dispatchEvent(new Event('input', { bubbles: true })); });
  await add(page);
  await expect(toastText(page, 'Note can be up to 120 characters')).toBeVisible();
  await expect(page.locator('#f-note')).toBeFocused();
  expect((await stored(page)).all).toHaveLength(0);
});

test('TC-M4-204 TC-M4-N13 HTML note is text', async ({ page }) => {
  page.on('dialog', () => { throw new Error('script ran'); });
  await openTracker(page);
  await fill(page, { amount: '10', note: '<img src=x onerror=alert(1)>' });
  await add(page);
  await expect(page.getByText('<img src=x onerror=alert(1)>', { exact: true })).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(0);
});

test('TC-M4-113 TC-M4-P10 picking 5 Mar 2026 shows the whole month, 5 Mar highlighted', async ({ page }) => {
  await openTracker(page, [ent({ id: 'm1', date: '2026-03-01', note: 'first' }), ent({ id: 'm5', date: '2026-03-05', note: 'fifth' }),
    ent({ id: 'm31', date: '2026-03-31', note: 'last' }), ent({ id: 'a1', date: '2026-04-01', note: 'april' })]);
  for (let i = 0; i < 9; i++) await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByRole('heading', { name: 'March 2026', exact: true })).toBeVisible();
  await page.locator('.cal').getByRole('button', { name: '5', exact: true }).click();
  for (const id of ['m1', 'm5', 'm31']) await expect(row(page, id)).toBeVisible();
  await expect(row(page, 'a1')).toHaveCount(0);
  await expect(row(page, 'm5')).toHaveClass(/erh/);
  await expect(row(page, 'm1')).not.toHaveClass(/erh/);
  const headers = await page.locator('.dg > span:first-child').allTextContents();
  expect(headers).toEqual(['31 Mar · Tue', '5 Mar · Thu', '1 Mar · Sun']);
  await expect(form(page).getByLabel('Date', { exact: true })).toHaveValue('2026-03-05');
});

test('TC-M4-P11 filter by Food and search "ravi" keeps the totals', async ({ page }) => {
  await openTracker(page, [ent({ id: 'f1', catId: 'c-food', amount: 300 }), ent({ id: 'r1', catId: 'c-rent', amount: 1000, note: 'paid RAVI' }),
    ent({ id: 'l1', typeId: 't-rcv', kind: 'receivable', catId: 'c-hand-loan-given', amount: 500, person: 'Ravi', status: 'open' })]);
  await expect(total(page, 'Spent')).toHaveText('₹1,300');
  const filters = page.locator('.filters');
  await filters.getByLabel('Category').selectOption('c-food');
  await expect(page.locator('.er')).toHaveCount(1);
  await expect(row(page, 'f1')).toBeVisible();
  await filters.getByLabel('Category').selectOption('');
  await filters.getByLabel('Search').fill('ravi');
  await expect(page.locator('.er')).toHaveCount(2);
  await expect(row(page, 'f1')).toHaveCount(0);
  await expect(total(page, 'Spent')).toHaveText('₹1,300');
  await expect(total(page, 'To receive')).toHaveText('₹500');
  await filters.getByLabel('Search').fill('nobody');
  await expect(page.getByText('No entries for these filters')).toBeVisible();
});

test('Review Focus 5: stray pending loan and deleted category', async ({ page }) => {
  await openTracker(page, [ent({ id: 'p1', typeId: 't-rcv', kind: 'receivable', catId: 'c-hand-loan-given', amount: 700, person: 'Anu',
    status: 'pending', due: '2026-12-20' }), ent({ id: 'u1', catId: 'c-gone', amount: 40 })]);
  await expect(row(page, 'u1')).toContainText('Uncategorised');
  await expect(row(page, 'p1')).toContainText('due 20 Dec 2026');
  await expect(total(page, 'To receive')).toHaveText('₹700');
});

test('empty month shows the empty message', async ({ page }) => {
  await openTracker(page);
  await expect(page.getByText('No entries for these filters')).toBeVisible();
  await expect(page.locator('.cal .day.today')).toHaveText('13');
});

test('Save failure keeps the input', async ({ page }) => {
  await openTracker(page);
  await page.evaluate(async () => { (await import(/* @vite-ignore */ '/src/store/local.ts')).close(); }); // IndexedDB gone → write throws
  await fill(page, { amount: '77', note: 'kept' });
  await add(page);
  await expect(toastText(page, "Couldn't save. Try again.")).toBeVisible();
  await expect(form(page).getByLabel('Amount (₹)')).toHaveValue('77');
  await expect(form(page).getByLabel('Note')).toHaveValue('kept');
});
