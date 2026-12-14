// M5 S7 journeys (M5 QA cases); Google and Drive faked (ADR-022), today = 2026-12-13.
import { test as base, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { M6_META, ONBOARDED_PROFILE, openM6, seed } from './seed.ts';

// Any CSP violation fails the test: the export libraries must run under the app's policy (ADR-020).
const test = base.extend<{ csp: void }>({
  csp: [async ({ page }, use) => {
    const bad: string[] = [];
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) bad.push(m.text()); });
    await use();
    expect(bad).toEqual([]);
  }, { auto: true }],
});

const rec = { updatedAt: 5, deviceId: 'd-x', deleted: false };
let n = 0;
const E = (date: string, catId: string, typeId: string, kind: string, amount: number, extra: object = {}) =>
  ({ id: 'e-' + ++n, date, catId, typeId, kind, amount, note: '', fixedId: null, person: null, due: null, status: null, settledOn: null, ...rec, ...extra });
const exp = (date: string, catId: string, amount: number, extra: object = {}) => E(date, catId, 't-exp', 'expense', amount, extra);
const salary = (date: string, amount: number) => E(date, 'c-salary', 't-inc', 'income', amount);
const DEC = () => [salary('2026-12-01', 50000), exp('2026-12-02', 'c-food', 8000), exp('2026-12-05', 'c-shopping', 3000, { note: 'Shoes' }),
  E('2026-12-04', 'c-hand-loan-given', 't-rcv', 'receivable', 2000, { person: 'Ravi', status: 'open', due: '2026-12-10' })];
const QUARTER = () => [...DEC(), exp('2026-10-05', 'c-food', 30000), exp('2026-11-05', 'c-food', 42000)];

const open = (page: Page, entries: { date: string }[], meta: object = {}) =>
  openM6(page, '#reports', { entries, meta: { profile: { ...ONBOARDED_PROFILE, name: 'Asha' }, ...meta } });
const paper = (page: Page) => page.locator('.paper');
const type = (page: Page, name: string) => page.getByLabel('Report type').selectOption({ label: name });
const note = (page: Page) => page.locator('[data-note]');
const button = (page: Page, name: 'PDF' | 'Excel') => page.getByRole('button', { name, exact: true });
const noPicker = (page: Page) => page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
async function download(page: Page, name: 'PDF' | 'Excel') {
  const wait = page.waitForEvent('download');
  await button(page, name).click();
  const d = await wait;
  return { name: d.suggestedFilename(), bytes: await readFile(await d.path()) };
}

test('TC-M5-P01 TC-M5-104 the Monthly preview has header, tiles, charts, highlights and budget columns', async ({ page }) => {
  await open(page, DEC());
  await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible();
  await expect(paper(page).getByRole('heading', { name: 'Monthly report' })).toBeVisible();
  await expect(paper(page).locator('.phd p')).toHaveText('Dec 2026 · Asha · generated 13 Dec 2026');
  await expect(paper(page).locator('.pk > div')).toHaveCount(6);
  await expect(paper(page).locator('canvas')).toHaveCount(6); // trend, category, mix, weekday, budget, loans
  for (const name of ['Highlights', 'Category breakdown', 'Top 5 one-off expenses', 'Loans: borrowed and lent', 'Transactions (3)'])
    await expect(paper(page).getByRole('heading', { name })).toBeVisible();
  await expect(paper(page).getByRole('columnheader', { name: 'Budget', exact: true })).toBeVisible();
  await expect(paper(page).getByRole('columnheader', { name: 'Used' })).toBeVisible();
  await expect(paper(page)).toContainText('Overdue · due 10 Dec 2026');
  // Each canvas got its chart, and the page does not scroll sideways at either width.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLCanvasElement>('.paper canvas')].every((c) => c.style.width !== ''))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('TC-M5-N05 TC-M5-103 no user selector; Category and transactions hidden where not allowed', async ({ page }) => {
  await open(page, DEC());
  await expect(page.getByLabel(/user|member|everyone/i)).toHaveCount(0);
  await expect(paper(page).locator('.phd p')).toContainText('Asha');
  await expect(page.getByLabel('Category', { exact: true })).toBeVisible();
  await type(page, 'Multi-month comparison');
  await expect(page.getByLabel('Category', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Include all transactions')).toBeChecked();
  await type(page, 'Loans & dues');
  await expect(page.getByLabel('Category', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Include all transactions')).toHaveCount(0);
  await expect(paper(page).locator('.pk > div')).toHaveCount(5);
  await expect(paper(page).locator('.phd p')).toContainText('All time');
});

test('TC-M5-P07 TC-M5-010 a category filter keeps income; the Category report needs one category', async ({ page }) => {
  await open(page, DEC());
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Food' });
  await expect(paper(page).locator('.pk > div').nth(0)).toContainText('₹50,000');
  await expect(paper(page).locator('.pk > div').nth(1)).toContainText('₹8,000');
  await type(page, 'Category');
  await expect(paper(page).getByRole('heading', { name: 'Category report · Food' })).toBeVisible();
  await expect(page.getByLabel('Category', { exact: true }).locator('option', { hasText: 'All categories' })).toHaveCount(0);
});

test('TC-M5-N03 TC-M5-005 the year is clamped to 2000 and 2100', async ({ page }) => {
  await open(page, DEC());
  await type(page, 'Yearly');
  const year = page.getByLabel('Year', { exact: true });
  await year.fill('1999');
  await year.blur();
  await expect(year).toHaveValue('2000');
  await year.fill('2101');
  await year.blur();
  await expect(year).toHaveValue('2100');
  await year.fill('');
  await year.blur();
  await expect(year).toHaveValue('2026');
});

test('TC-M5-104 a cleared month or date field keeps the last valid period', async ({ page }) => {
  await open(page, DEC());
  await page.getByLabel('Month', { exact: true }).fill('');
  await expect(paper(page).locator('.phd p')).toContainText('Dec 2026');
  await type(page, 'Custom days');
  await page.getByLabel('From', { exact: true }).fill('2026-12-01');
  await page.getByLabel('From', { exact: true }).fill('');
  await expect(paper(page).locator('.phd p')).toContainText('1 Dec 2026 – 13 Dec 2026');
});

test('TC-M5-P03 the week is shown Monday to Sunday under the field', async ({ page }) => {
  await open(page, DEC());
  await type(page, 'Week-wise');
  await expect(page.locator('[data-week]')).toHaveText('7 Dec 2026 – 13 Dec 2026');
});

test('TC-M5-N06 TC-M5-109 an empty month has no charts', async ({ page }) => {
  await open(page, DEC());
  await page.getByLabel('Month', { exact: true }).fill('2026-03');
  await expect(paper(page)).toContainText('No entries in this period.');
  await expect(paper(page).locator('canvas')).toHaveCount(0);
});

test('TC-M5-N06 TC-M5-016 a month with only a loan is not empty', async ({ page }) => {
  await open(page, DEC().filter((e) => e.kind === 'receivable'));
  await expect(paper(page).getByRole('heading', { name: 'Loans: borrowed and lent' })).toBeVisible();
  await expect(paper(page).getByRole('heading', { name: 'Loans in this period' })).toBeVisible();
  await expect(paper(page)).not.toContainText('No entries in this period.');
  await expect(paper(page)).not.toContainText('Transactions');
});

test('TC-M5-N04 TC-M5-109 no loans: zero tiles and "No loans yet."', async ({ page }) => {
  await open(page, [salary('2026-12-01', 100)]);
  await type(page, 'Loans & dues');
  await expect(paper(page).locator('.pk b')).toHaveText(['₹0', '₹0', '₹0', '₹0', '₹0']);
  await expect(paper(page)).toContainText('No loans yet.');
});

test('TC-M5-109 a deleted category is Uncategorised', async ({ page }) => {
  await open(page, [exp('2026-12-02', 'c-gone', 700), exp('2026-12-03', 'c-food', 100)]);
  // Grey in the breakdown, top 5 and transactions; a live category is not.
  const grey = 'rgb(91, 103, 130)';
  const cells = paper(page).locator('table').getByText('Uncategorised', { exact: true });
  await expect(cells).toHaveCount(3);
  for (const cell of await cells.all()) await expect(cell).toHaveCSS('color', grey);
  await expect(paper(page).locator('table').getByText('Food', { exact: true }).first()).not.toHaveCSS('color', grey);
});

test('TC-M5-N11 TC-M5-102 an older year that cannot be downloaded leaves a note and the local data', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 13, 10));
  const drive = await seed(page, { ...M6_META, profile: ONBOARDED_PROFILE }, { 2026: DEC() }, '#reports',
    { withSeeds: true, driveFiles: { 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [] } } });
  const id = [...drive.files].find(([, f]) => f.name === 'paisaflow-entries-2025.json')![0];
  await page.route(new RegExp(`googleapis\\.com/drive/.*/files/${id}\\b`), (r) => r.fulfill({ status: 500, json: {} }));
  await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible();
  await type(page, 'Multi-month comparison');
  await page.getByLabel('From month').fill('2025-11');
  await page.getByLabel('To month').fill('2026-01');
  await expect(page.getByText('Some older entries are not on this device yet. Connect to the internet to include them.')).toBeVisible({ timeout: 30_000 });
  await expect(paper(page).getByRole('heading', { name: 'Multi-month comparison' })).toBeVisible();
});

test('TC-M5-P08 TC-M5-108 downloads the PDF by name', async ({ page }) => {
  await noPicker(page);
  await open(page, DEC());
  await expect(note(page)).toHaveText('Excel has separate sheets for summary, statement, categories, entries and loans.');
  const file = await download(page, 'PDF');
  expect(file.name).toBe('PaisaFlow Monthly report Dec 2026.pdf');
  expect(file.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(file.bytes.toString('latin1')).toContain('/Subtype /Image');
  await expect(note(page)).toHaveText('PDF saved.');
});

test('TC-M5-P11 downloads the Excel workbook of a multi-month report', async ({ page }) => {
  await noPicker(page);
  await open(page, QUARTER());
  await type(page, 'Multi-month comparison');
  await expect(paper(page).getByRole('heading', { name: 'Monthly statement' })).toBeVisible();
  await expect(paper(page).locator('canvas')).toHaveCount(7);
  const file = await download(page, 'Excel');
  expect(file.name).toBe('PaisaFlow Multi-month comparison 1 Oct 2026 - 31 Dec 2026.xlsx');
  expect(file.bytes.subarray(0, 2).toString()).toBe('PK');
  await expect(note(page)).toHaveText('Excel file saved.');
});

test('TC-M5-N07 TC-M5-106 a cancelled save dialog', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { showSaveFilePicker: () => Promise.reject(new DOMException('', 'AbortError')) }));
  await open(page, DEC());
  await button(page, 'Excel').click();
  await expect(note(page)).toHaveText('Download cancelled.');
  await expect(button(page, 'Excel')).toBeEnabled();
});

test('TC-M5-N09 TC-M5-107 a blocked library is named', async ({ page }) => {
  await open(page, DEC());
  await page.route(/\/node_modules\/.*(jspdf|exceljs)/, (r) => r.abort());
  await button(page, 'PDF').click();
  await expect(note(page)).toHaveText('PDF library did not load. Check your connection and reload.');
  await button(page, 'Excel').click();
  await expect(note(page)).toHaveText('Excel library did not load. Check your connection and reload.');
});

test('TC-M5-P10 Malayalam screen, English PDF', async ({ page }) => {
  await noPicker(page);
  await open(page, DEC(), { prefs: { ...M6_META.prefs, lang: 'ml' } });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('റിപ്പോർട്ടുകൾ');
  await expect(paper(page).getByRole('heading', { name: 'പ്രതിമാസ റിപ്പോർട്ട്' })).toBeVisible();
  const file = await download(page, 'PDF');
  expect(file.bytes.toString('latin1')).toContain('Monthly report');
});
