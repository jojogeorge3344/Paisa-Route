// M6 S12 Language. Google and Drive faked with page.route (seed.ts, ADR-022); today = 2026-12-13.
import { test, expect } from '@playwright/test';
import { openM6, fakeDrive, gisScript, signedIn } from './seed.ts';

test('TC-M6-117 TC-M6-P14 Hindi on A re-renders and reaches B', async ({ browser }) => {
  const a = await browser.newPage();
  const drive = await openM6(a, '#settings/lang');
  await expect(a.getByRole('heading', { name: 'Language preference' })).toBeVisible();
  await expect(a.getByRole('button', { name: /English/ })).toHaveAttribute('aria-pressed', 'true');
  await a.getByRole('button', { name: /हिन्दी/ }).click();
  await expect(a.getByText('भाषा बदली गई')).toBeVisible();
  await expect(a.getByRole('button', { name: /हिन्दी/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(a.getByRole('button', { name: /English/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(a.locator('html')).toHaveAttribute('lang', 'hi');
  const metaOnDrive = () => [...drive.files.values()].find((f) => f.name === 'paisaflow-meta.json')?.body ?? '';
  await expect.poll(() => JSON.parse(metaOnDrive() || '{}').prefs?.lang, { timeout: 10_000 }).toBe('hi'); // pushed after the debounce

  // Device B: same account, fresh IndexedDB, same Drive → pulls prefs.lang 'hi'.
  const b = await browser.newPage();
  await b.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: gisScript('ok') }));
  await fakeDrive(b, {}, drive.files).install();
  await signedIn(b);
  await b.goto('/');
  await expect(b.locator('html')).toHaveAttribute('lang', 'hi');
  await a.close();
  await b.close();
});
