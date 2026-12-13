import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// base './' keeps asset paths relative: the site is served under /Paisa-Route/ (ADR-021).
export default defineConfig({
  base: './',
  plugins: [svelte()],
  // Vitest runs Svelte components in jsdom: use Svelte's browser build, not the SSR one.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  // Unit + integration tests live next to the code; Playwright owns tests/e2e (ADR-022).
  test: { include: ['src/**/*.test.ts'] },
});
