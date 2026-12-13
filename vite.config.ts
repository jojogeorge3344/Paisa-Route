import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readFileSync, writeFileSync } from 'node:fs';

const VERSION = String(Date.now());
// public/ is copied as-is, so stamp the build time into dist/sw.js: new bytes per build make browsers install the update.
const swVersion = { name: 'sw-version', apply: 'build' as const, closeBundle() {
  const f = new URL('./dist/sw.js', import.meta.url);
  writeFileSync(f, readFileSync(f, 'utf8').replace('__APP_VERSION__', VERSION));
} };

// base './' keeps asset paths relative: the site is served under /Paisa-Route/ (ADR-021).
export default defineConfig({
  base: './',
  plugins: [svelte(), swVersion],
  // Vitest runs Svelte components in jsdom: use Svelte's browser build, not the SSR one.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  // Unit + integration tests live next to the code; Playwright owns tests/e2e (ADR-022).
  test: { include: ['src/**/*.test.ts'] },
});
