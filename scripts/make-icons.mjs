// One-off: render public/icons/icon.svg (mockup .logo mark, D-11) to the PNGs the manifest needs.
// Run `node scripts/make-icons.mjs` after changing the SVG, then commit the PNGs.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const dir = new URL('../public/icons/', import.meta.url);
const svg = readFileSync(new URL('icon.svg', dir), 'utf8');
// Maskable: full-bleed gradient, mark scaled into the 80 % safe zone.
const maskable = svg.replace(' rx="162"', '').replace('font-size="243"', 'font-size="194"');

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, src, size] of [['icon-192.png', svg, 192], ['icon-512.png', svg, 512], ['icon-maskable-512.png', maskable, 512]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${src.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: new URL(name, dir).pathname.replace(/^\/([A-Za-z]:)/, '$1'), omitBackground: true });
}
await browser.close();
