// M6 S11 Backup card journeys. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openM6, store, M6_META } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const ent = (id: string, p: object = {}) => ({ id, date: '2026-12-10', typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 100, note: '',
  fixedId: null, person: null, due: null, status: null, settledOn: null, ...live, ...p });
const e25 = ent('e-25', { date: '2025-03-01', updatedAt: 3, deviceId: 'd-old' });
const card = (page: Page) => page.locator('[data-backup]');

async function open(page: Page, o: Parameters<typeof openM6>[2] = {}) {
  const drive = await openM6(page, '#settings/prefs', o);
  await expect(card(page).getByRole('heading', { name: 'Backup' })).toBeVisible();
  // The chip reads "Saved · …" from the stored lastSync before the boot pull has run; now() joins that run and resolves when idle.
  await page.evaluate(async () => (await import(/* @vite-ignore */ '/src/store/sync.ts')).now());
  await expect(card(page).locator('.sync')).toContainText('Saved to Google Drive ·'); // boot sync settled
  return drive;
}
const backupFile = (p: object = {}, entries: object[] = []) => ({ name: 'b.json', mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({ app: 'PaisaFlow', kind: 'backup', schema: 1, exportedAt: '2026-12-01T10:00:00.000Z', sub: '1', email: 'tester@example.com',
    meta: { types: [], categories: [], fixed: [], budgets: [] }, entries, ...p })) });
const pick = (page: Page, file: ReturnType<typeof backupFile> | { name: string; mimeType: string; buffer: Buffer }) =>
  card(page).locator('input[type=file]').setInputFiles(file);
const knows2025 = (page: Page) => expect.poll(() => page.evaluate(async () => {
  const l = await import(/* @vite-ignore */ '/src/store/local.ts');
  return [!!l.getDevice().fileIds['paisaflow-entries-2025.json'], !!l.getEntry('e-25')];
})).toEqual([true, false]);

test('TC-M6-110 TC-M6-P09 Back up now, double tap runs once', async ({ page }) => {
  const drive = await open(page, { entries: [ent('a')] });
  await page.route('https://www.googleapis.com/**', async (r) => { await new Promise((res) => setTimeout(res, 300)); await r.fallback(); });
  await expect(card(page).locator('.sync')).toHaveText(/^Saved to Google Drive · /); // the boot sync has ended
  drive.calls.length = 0;
  await card(page).getByRole('button', { name: 'Back up now' }).dblclick();
  await expect(card(page).locator('.sync')).toHaveText('Saving…');
  await expect(card(page).getByRole('button', { name: 'Back up now' })).toBeDisabled();
  await expect(card(page).locator('.sync')).toHaveText(/^Saved to Google Drive · /);
  await expect(card(page).getByRole('button', { name: 'Back up now' })).toBeEnabled();
  expect(drive.calls.filter((c) => c.method === 'GET' && c.url.includes('alt=media'))).toHaveLength(2); // meta + 2026, once
});

test('TC-M6-110 last backup and entry count', async ({ page }) => {
  await open(page, { entries: [ent('a'), ent('b'), ent('c'), ent('d', { deleted: true })] });
  await expect(card(page).locator('[data-last]')).toHaveText('just now');
  await expect(card(page).locator('[data-count]')).toHaveText('3');
  await expect(card(page).locator('.sync')).toHaveText(/^Saved to Google Drive · /); // the boot sync has ended
  await page.evaluate(async () => (await import(/* @vite-ignore */ '/src/store/local.ts')).saveDevice({ lastSync: {} }));
  await page.goto('/#settings/fixed');
  await page.goto('/#settings/prefs');
  await expect(card(page).locator('[data-last]')).toHaveText('Not backed up yet');
});

test('TC-M6-111 download includes an un-cached year', async ({ page }) => {
  await open(page, { entries: [ent('a'), ent('t', { deleted: true })], driveFiles: { 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [e25] } } });
  await knows2025(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), card(page).getByRole('button', { name: 'Download a copy (JSON)' }).click()]);
  expect(dl.suggestedFilename()).toBe('PaisaFlow backup 2026-12-13.json');
  const json = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  expect(json).toMatchObject({ app: 'PaisaFlow', kind: 'backup', schema: 1, sub: '1', email: 'tester@example.com' });
  expect(json.meta.sync).toBeUndefined();
  expect(json.entries.map((e: { id: string }) => e.id).sort()).toEqual(['a', 'e-25', 't']);
  await expect(page.getByText('Backup file saved.', { exact: true })).toBeVisible();
});

test('TC-M6-111 download offline', async ({ page }) => {
  await open(page, { entries: [ent('a')], driveFiles: { 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [e25] } } });
  await knows2025(page);
  await page.route('https://www.googleapis.com/**', (r) => r.abort('internetdisconnected'));
  const [dl] = await Promise.all([page.waitForEvent('download'), card(page).getByRole('button', { name: 'Download a copy (JSON)' }).click()]);
  expect(JSON.parse(readFileSync(await dl.path(), 'utf8')).entries.map((e: { id: string }) => e.id)).toEqual(['a']);
  await expect(page.getByText('Backup file saved. Older years not on this device are missing.')).toBeVisible();
});

test('TC-M6-112 TC-M6-P10 restore keeps newer local, adds missing', async ({ page }) => {
  await open(page, { entries: [ent('X', { amount: 700, updatedAt: 50 })] });
  await pick(page, backupFile({}, [ent('X', { amount: 500, updatedAt: 1 }), e25]));
  await expect(page.getByRole('dialog')).toContainText('Add back anything missing from this backup of 1 Dec 2026? Newer changes are kept.');
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Backup restored: 1 entries')).toBeVisible();
  const { entries, outbox } = await store(page);
  expect(entries.find((e: { id: string }) => e.id === 'X')).toMatchObject({ amount: 700 });
  expect(entries.find((e: { id: string }) => e.id === 'e-25')).toMatchObject({ updatedAt: 3, deviceId: 'd-old' });
  expect(outbox).toEqual(expect.arrayContaining(['paisaflow-entries-2025.json']));
});

test('TC-M6-N09 TC-M6-N10 rejected files', async ({ page }) => {
  await open(page);
  await pick(page, { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await expect(page.getByText('This file is not a PaisaFlow backup')).toBeVisible();
  await pick(page, backupFile({ sub: '2' }));
  await expect(page.getByText('This backup belongs to a different Google account')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('TC-M6-018 damaged records note', async ({ page }) => {
  await open(page);
  await pick(page, backupFile({}, [ent('ok'), ent('bad1', { amount: -5 }), ent('bad2', { date: '2026-13-45' })]));
  await expect(page.getByRole('dialog')).toContainText('2 damaged records will be skipped.');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  expect((await store(page)).entries.map((e: { id: string }) => e.id)).toEqual([]);
});

test('TC-M6-112 RF3 restored HTML name renders as text', async ({ page }) => {
  let alerted = false;
  page.on('dialog', (d) => { alerted = true; void d.dismiss(); });
  await open(page);
  const evil = '<img src=x onerror=alert(1)>';
  await pick(page, backupFile({ meta: { ...M6_META, types: [], fixed: [], budgets: [],
    categories: [{ id: 'c-evil', name: evil, typeId: 't-exp', kind: 'expense', grp: 'need', pct: 0, color: '#123456', updatedAt: 9, deviceId: 'd-z', deleted: false }] } }));
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Backup restored: 0 entries')).toBeVisible();
  await page.goto('/#settings/categories');
  await expect(page.locator('tr[data-id="c-evil"]')).toContainText(evil);
  await expect(page.locator('main img')).toHaveCount(0);
  expect(alerted).toBe(false);
});
