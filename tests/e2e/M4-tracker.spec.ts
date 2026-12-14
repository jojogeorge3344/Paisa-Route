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
// Drive unreachable: else a sync (boot pull or 3 s debounce) uploads the write and empties the outbox before it is read.
const offDrive = (page: Page) => page.route('https://www.googleapis.com/{drive,upload}/**', (r) => r.abort());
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
  await offDrive(page);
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

// ---------- Task 9: edit, year move, delete ----------
test('TC-M4-102 TC-M4-P05 edit amount keeps the id', async ({ page }) => {
  await openTracker(page, [ent({ id: 'e-450', amount: 450, note: 'Dinner' })]);
  await row(page, 'e-450').getByRole('button', { name: 'Edit entry' }).click();
  await expect(form(page).getByRole('heading', { name: 'Edit entry' })).toBeVisible();
  await expect(form(page).getByLabel('Amount (₹)')).toHaveValue('450');
  await expect(form(page).getByRole('button', { name: 'Cancel' })).toBeVisible();
  await fill(page, { amount: '500' });
  await form(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(toastText(page, 'Entry updated')).toBeVisible();
  expect(await getStored(page, 'e-450')).toMatchObject({ amount: 500, deleted: false });
  expect((await stored(page)).all).toHaveLength(1);
  await expect(form(page).getByRole('heading', { name: 'Add entry' })).toBeVisible();
});

test('Edit then Cancel leaves the entry unchanged', async ({ page }) => {
  await openTracker(page, [ent({ id: 'e-1', amount: 450 })]);
  await row(page, 'e-1').getByRole('button', { name: 'Edit entry' }).click();
  await fill(page, { amount: '999' });
  await form(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(form(page).getByRole('heading', { name: 'Add entry' })).toBeVisible();
  expect(await getStored(page, 'e-1')).toMatchObject({ amount: 450 });
});

test('month arrows while editing keep the entry date', async ({ page }) => {
  await openTracker(page, [ent({ id: 'e-mv', date: '2026-12-10', amount: 70 })]);
  await row(page, 'e-mv').getByRole('button', { name: 'Edit entry' }).click();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: 'January 2027', exact: true })).toBeVisible();
  await expect(form(page).getByLabel('Date', { exact: true })).toHaveValue('2026-12-10');
  await form(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(toastText(page, 'Entry updated')).toBeVisible();
  expect(await getStored(page, 'e-mv')).toMatchObject({ date: '2026-12-10', deleted: false });
});

test('TC-M4-104 TC-M4-P06 edit into next year moves the entry', async ({ page }) => {
  await openTracker(page, [ent({ id: 'e-dec30', date: '2026-12-30', amount: 800 })]);
  await row(page, 'e-dec30').getByRole('button', { name: 'Edit entry' }).click();
  await offDrive(page);
  await fill(page, { date: '2027-01-02' });
  await form(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(toastText(page, 'Entry updated')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'January 2027', exact: true })).toBeVisible();
  const old = await getStored(page, 'e-dec30');
  expect(old).toMatchObject({ deleted: true, date: '2026-12-30' });
  const s = await stored(page);
  expect(s.all).toHaveLength(1);
  expect(s.all[0]).toMatchObject({ date: '2027-01-02', amount: 800 });
  expect(s.all[0].id).not.toBe('e-dec30');
  expect(s.outbox).toEqual(expect.arrayContaining(['paisaflow-entries-2026.json', 'paisaflow-entries-2027.json']));
  await expect(row(page, s.all[0].id)).toBeVisible();
});

test('TC-M4-103 TC-M4-P07 delete leaves a tombstone', async ({ page }) => {
  await openTracker(page, [ent({ id: 'e-del', amount: 60 })]);
  await row(page, 'e-del').getByRole('button', { name: 'Delete entry' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('Delete this entry?');
  await dlg.getByRole('button', { name: 'Delete' }).click();
  await expect(toastText(page, 'Entry deleted')).toBeVisible();
  await expect(row(page, 'e-del')).toHaveCount(0);
  expect(await getStored(page, 'e-del')).toMatchObject({ id: 'e-del', date: '2026-12-10', deleted: true });
});

test('TC-M4-N08 cancelling delete keeps the row', async ({ page }) => {
  await openTracker(page, [ent({ id: 'e-keep', amount: 60 })]);
  await row(page, 'e-keep').getByRole('button', { name: 'Delete entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(row(page, 'e-keep')).toBeVisible();
  expect(await getStored(page, 'e-keep')).toMatchObject({ deleted: false });
});

test('TC-M4-106 TC-M4-N11 deleted fixed entry stays deleted after reload', async ({ page }) => {
  const f1 = { id: 'f-1', name: 'House rent', catId: 'c-rent', amount: 12000, day: 5, from: '2026-12', until: null, active: true, ...live };
  await openTracker(page, [ent({ id: 'e-fix-f-1-2026-12', date: '2026-12-05', catId: 'c-rent', amount: 12000, note: 'House rent', fixedId: 'f-1', updatedAt: 0 })],
    { ...META, fixed: [f1] });
  await row(page, 'e-fix-f-1-2026-12').getByRole('button', { name: 'Delete entry' }).click();
  await expect(page.getByRole('dialog')).toContainText('Delete this fixed entry for this month only? It will not be added again for this month.');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(toastText(page, 'Entry deleted')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Financial Tracker' })).toBeVisible();
  await expect(page.getByText('No entries for these filters')).toBeVisible();
  expect(await getStored(page, 'e-fix-f-1-2026-12')).toMatchObject({ deleted: true });
});

// ---------- Task 10: loan cards, Mark settled, Net position ----------
const rcv = (p: E) => ent({ typeId: 't-rcv', kind: 'receivable', catId: 'c-hand-loan-given', status: 'open', ...p });
const pay = (p: E) => ent({ typeId: 't-pay', kind: 'payable', catId: 'c-borrowed', status: 'open', ...p });
const loanCard = (page: Page, title: string) => page.locator('.card', { has: page.getByRole('heading', { name: title, exact: true }) });

test('TC-M4-110 TC-M4-P08 Mark settled on a To receive loan', async ({ page }) => {
  await openTracker(page, [rcv({ id: 'l-ravi', amount: 2000, person: 'Ravi', due: '2026-12-10' })]);
  const card = loanCard(page, 'I will receive');
  const overdue = card.getByText('overdue 10 Dec 2026');
  await expect(overdue).toBeVisible();
  await expect(overdue).toHaveClass(/rd/);
  await expect(card).toContainText('₹2,000');
  await expect(total(page, 'To receive')).toHaveText('₹2,000');
  await card.getByRole('button', { name: 'Mark settled' }).click();
  await expect(toastText(page, 'Marked as received today')).toBeVisible();
  await expect(card.getByText('Settled on 13 Dec 2026')).toBeVisible();
  await expect(row(page, 'l-ravi')).toContainText('Settled on 13 Dec 2026');
  await expect(total(page, 'To receive')).toHaveText('₹0');
  await expect(card.getByRole('button', { name: 'Mark settled' })).toHaveCount(0);
  expect(await getStored(page, 'l-ravi')).toMatchObject({ status: 'settled', settledOn: '2026-12-13' });
});

test('TC-M4-111 TC-M4-P09 Mark settled on a To pay loan; Net position', async ({ page }) => {
  await openTracker(page, [pay({ id: 'l-pay', amount: 500, person: 'Anu', due: '2026-12-20' }), rcv({ id: 'l-r', amount: 2000, person: 'Ravi', due: '2026-12-25' })]);
  const net = page.locator('.card', { hasText: 'Net position' }).locator('.v');
  await expect(net).toHaveText('₹1,500');
  const card = loanCard(page, 'I have to pay');
  await expect(card).toContainText('due 20 Dec 2026');
  await card.getByRole('button', { name: 'Mark settled' }).click();
  await expect(toastText(page, 'Marked as paid today')).toBeVisible();
  await expect(net).toHaveText('₹2,000');
});

test('TC-M4-N09 open loan with no due date shows Pending, never overdue', async ({ page }) => {
  await openTracker(page, [rcv({ id: 'l-old', date: '2024-01-01', amount: 300, person: 'Old friend' })]);
  const card = loanCard(page, 'I will receive');
  await expect(card).toContainText('Pending');
  await expect(card).not.toContainText('overdue');
  await expect(total(page, 'To receive')).toHaveText('₹300');
});

test('empty loan cards show All clear', async ({ page }) => {
  await openTracker(page);
  await expect(loanCard(page, 'I will receive').getByText('All clear')).toBeVisible();
  await expect(loanCard(page, 'I have to pay').getByText('All clear')).toBeVisible();
});

// ---------- Task 11: Fixed, coming up; postDue triggers; offline ----------
const fixed = (id: string, name: string, day: number, amount = 12000) =>
  ({ id, name, catId: 'c-rent', amount, day, from: '2026-12', until: null, active: true, ...live });
const FMETA = { ...META, fixed: [fixed('f-1', 'House rent', 5), fixed('f-2', 'Netflix', 20, 649)] };

test('TC-M4-105 TC-M4-P12 boot posts the due fixed entry once; coming-up card; Manage', async ({ page }) => {
  await openTracker(page, [], FMETA);
  const posted = row(page, 'e-fix-f-1-2026-12');
  await expect(posted).toContainText('House rent');
  await expect(posted.locator('.pill', { hasText: 'Fixed' })).toBeVisible();
  await page.reload(); // boot runs postDue again: still one
  await expect(posted).toBeVisible();
  expect((await stored(page)).all.filter((e: { fixedId: string }) => e.fixedId === 'f-1')).toHaveLength(1);
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Fixed, coming up' }) });
  await expect(card).toContainText('Netflix');
  await expect(card).toContainText('auto-adds on 20 Dec');
  await expect(card).not.toContainText('House rent');
  await card.getByRole('button', { name: 'Manage' }).click();
  await expect(page).toHaveURL(/#settings\/fixed$/);
});

test('TC-M4-N10 / D-23 not before its day; posted on visibilitychange when the date changes', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 4, 10));
  await seed(page, FMETA, {}, '#tracker');
  await expect(page.getByRole('heading', { name: 'Financial Tracker' })).toBeVisible();
  await expect(page.locator('.er')).toHaveCount(0);
  await page.clock.setFixedTime(new Date(2026, 11, 5, 9));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(row(page, 'e-fix-f-1-2026-12')).toBeVisible();
});

test('a new day on visibilitychange moves today even when nothing posts', async ({ page }) => {
  await openTracker(page);
  const cal = page.locator('.cal');
  await expect(cal.getByRole('button', { name: '13', exact: true })).toHaveAttribute('aria-current', 'date');
  await page.clock.setFixedTime(new Date(2026, 11, 14, 9));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(cal.getByRole('button', { name: '14', exact: true })).toHaveAttribute('aria-current', 'date');
});

test('TC-M4-206 TC-M4-P14 offline add, edit, delete and settle reach Drive after reconnect', async ({ page, context }) => {
  const drive = await openTracker(page, [ent({ id: 'e-edit', amount: 100, note: 'to edit' }), ent({ id: 'e-gone', amount: 50, note: 'to delete' }),
    rcv({ id: 'l-ravi', amount: 2000, person: 'Ravi', due: '2026-12-20' })]);
  await context.setOffline(true);
  await fill(page, { amount: '321', note: 'offline add' });
  await add(page);
  await expect(toastText(page, 'Entry added')).toBeVisible();
  await row(page, 'e-edit').getByRole('button', { name: 'Edit entry' }).click();
  await fill(page, { amount: '150' });
  await form(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(toastText(page, 'Entry updated')).toBeVisible();
  await row(page, 'e-gone').getByRole('button', { name: 'Delete entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(toastText(page, 'Entry deleted')).toBeVisible();
  await loanCard(page, 'I will receive').getByRole('button', { name: 'Mark settled' }).click();
  await expect(toastText(page, 'Marked as received today')).toBeVisible();
  await context.setOffline(false);
  await expect.poll(() => {
    const f = [...drive.files.values()].find((x) => x.name === 'paisaflow-entries-2026.json');
    if (!f) return null;
    const es = JSON.parse(f.body).entries as { id: string; amount: number; note: string; deleted: boolean; status: string }[];
    return { add: es.some((e) => e.note === 'offline add' && e.amount === 321), edit: es.find((e) => e.id === 'e-edit')?.amount,
      del: es.find((e) => e.id === 'e-gone')?.deleted, settle: es.find((e) => e.id === 'l-ravi')?.status };
  }, { timeout: 15000 }).toEqual({ add: true, edit: 150, del: true, settle: 'settled' });
});
