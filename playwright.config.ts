import { defineConfig, devices } from '@playwright/test';

// E2E smoke journeys with Google sign-in and Drive faked via page.route (ADR-022). Never real Google.
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:5173' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 780 } } },
  ],
  // 5173 is the localhost origin already authorised in Google Cloud (ADR-021).
  webServer: { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true,
    env: { VITE_GOOGLE_CLIENT_ID: 'e2e-client.apps.googleusercontent.com' } }, // GIS is faked in e2e; never a real ID
});
