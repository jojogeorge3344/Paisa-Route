// M6 S11 Delete my data journeys (ADR-017). Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect, type Page } from '@playwright/test';
import { openM6, store } from './seed.ts';

const live = { updatedAt: 1, deviceId: 'd-t', deleted: false };
const ent = (id: string, date = '2026-12-10') => ({ id, date, typeId: 't-exp', kind: 'expense', catId: 'c-food', amount: 100, note: '',
  fixedId: null, person: null, due: null, status: null, settledOn: null, ...live });
const DRIVE_FAIL = 'Could not delete your Google Drive copy. Check your connection and try again.';
const dialog = (page: Page) => page.getByRole('dialog');

async function open(page: Page, o: Parameters<typeof openM6>[2] = {}) {
  const drive = await openM6(page, '#settings/prefs', { entries: [ent('a')], ...o });
  await expect(page.locator('[data-backup] .sync')).toContainText('Saved to Google Drive ·'); // boot sync settled
  await page.getByRole('button', { name: 'Delete my data' }).click();
  await expect(dialog(page)).toContainText('Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first.');
  return drive;
}
const dbNames = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
const lists = (calls: { method: string; url: string }[]) => calls.filter((c) => c.method === 'GET' && /in%20parents/.test(c.url)).length;

test('TC-M6-113 TC-M6-N11 Confirm needs exact DELETE; Esc closes', async ({ page }) => {
  const drive = await open(page);
  await expect(page.locator('dialog[open]')).toHaveCount(1); // native modal <dialog>
  const input = dialog(page).getByLabel('Type DELETE to confirm');
  await expect(input).toBeFocused();
  const confirm = dialog(page).getByRole('button', { name: 'Confirm' });
  await expect(confirm).toBeDisabled();
  await input.fill('delete');
  await expect(confirm).toBeDisabled();
  await input.fill('  DELETE ');
  await expect(confirm).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  expect(await dbNames(page)).toContain('paisaflow-1');
  expect((await store(page)).entries).toHaveLength(1);
  expect([...drive.files.values()].length).toBe(2);
});

test('TC-M6-114 TC-M6-P11 deletes Drive, local, revokes, signs out', async ({ page }) => {
  const drive = await open(page, { driveFiles: { 'paisaflow-entries-2025.json': { schema: 1, year: 2025, entries: [ent('e-25', '2025-03-01')] } } });
  expect([...drive.files.values()].map((f) => f.name).sort()).toEqual(['paisaflow-entries-2025.json', 'paisaflow-entries-2026.json', 'paisaflow-meta.json']);
  await dialog(page).getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialog(page).getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Your data was deleted')).toBeVisible();
  await expect(page).toHaveURL(/#login$/);
  expect(drive.files.size).toBe(0);
  expect(drive.calls.filter((c) => c.method === 'DELETE')).toHaveLength(4); // 3 files + the folder
  expect(await dbNames(page)).not.toContain('paisaflow-1');
  expect(await page.evaluate(() => (window as unknown as { __revoked?: string[] }).__revoked)).toEqual(['t']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paisaflow-boot')!))).toEqual({ sub: null, lang: 'en', theme: 'light' });
  await page.reload();
  await expect(page).toHaveURL(/#login$/); // signed out: stays on S1
});

test('TC-M6-115 TC-M6-N12 offline keeps everything and restarts sync', async ({ page }) => {
  const drive = await open(page);
  const before = [...drive.files.values()].map((f) => f.body);
  await page.route('https://www.googleapis.com/**', (r) => r.abort('internetdisconnected'));
  await dialog(page).getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialog(page).getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText(DRIVE_FAIL)).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  expect(await dbNames(page)).toContain('paisaflow-1');
  expect((await store(page)).entries).toHaveLength(1);
  expect([...drive.files.values()].map((f) => f.body)).toEqual(before);
  await page.unroute('https://www.googleapis.com/**');
  drive.calls.length = 0;
  await page.getByLabel('Currency symbol').selectOption('$'); // a later edit is pushed: sync was restarted
  await expect.poll(() => drive.calls.filter((c) => c.method === 'PATCH').length, { timeout: 10_000 }).toBeGreaterThan(0);
});

test('TC-M6-114 RF4 double tap starts one run', async ({ page }) => {
  const drive = await open(page);
  await dialog(page).getByLabel('Type DELETE to confirm').fill('DELETE');
  drive.calls.length = 0;
  await dialog(page).getByRole('button', { name: 'Confirm' }).dblclick();
  await expect(page.getByText('Your data was deleted')).toBeVisible();
  expect(lists(drive.calls)).toBe(1);
});

test('TC-M6-115 local delete failure offers Try again', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = IDBFactory.prototype.deleteDatabase;
    let n = 0;
    IDBFactory.prototype.deleteDatabase = function (name: string) {
      if (n++ > 0) return orig.call(this, name);
      const r = {} as IDBOpenDBRequest;
      setTimeout(() => (r.onerror as (() => void) | null)?.(), 0);
      return r;
    };
  });
  const drive = await open(page);
  await dialog(page).getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialog(page).getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText("Couldn't save. Try again.")).toBeVisible();
  expect(drive.files.size).toBe(0); // Drive copy already gone
  await dialog(page).getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Your data was deleted')).toBeVisible();
  await expect(page).toHaveURL(/#login$/);
  expect(await dbNames(page)).not.toContain('paisaflow-1');
});
