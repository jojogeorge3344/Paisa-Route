import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const VERSION = String(Date.now());
// public/ is copied as-is, so stamp the build time into dist/sw.js: new bytes per build make browsers install the update.
// Also list the hashed JS/CSS bundle in SHELL, so an offline open after install or deploy has its scripts (M7-LLD §9.1).
const swVersion = { name: 'sw-version', apply: 'build' as const, closeBundle() {
  const f = new URL('./dist/sw.js', import.meta.url);
  writeFileSync(f, readFileSync(f, 'utf8').replace('__APP_VERSION__', VERSION)
    .replace('/*ASSETS*/', readdirSync(new URL('./dist/assets', import.meta.url)).map((a) => `, './assets/${a}'`).join('')));
} };

// base './' keeps asset paths relative: the site is served under /Paisa-Route/ (ADR-021).
// A production bundle without the client ID would ship a dead Sign-in button: refuse to build it.
const requireClientId = (mode: string) => ({ name: 'require-client-id', apply: 'build' as const, buildStart() {
  if (mode !== 'test' && !loadEnv(mode, process.cwd(), 'VITE_').VITE_GOOGLE_CLIENT_ID?.trim()) {
    throw new Error('VITE_GOOGLE_CLIENT_ID is not set. See Docs/Setup/Google-Auth.md.');
  }
} });

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [svelte(), swVersion, requireClientId(mode)],
  // Vitest runs Svelte components in jsdom: use Svelte's browser build, not the SSR one.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  // Unit + integration tests live next to the code; Playwright owns tests/e2e (ADR-022).
  // Fixed non-secret test ID: GIS is always faked in tests.
  test: { include: ['src/**/*.test.ts'], env: { VITE_GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com' } },
}));
