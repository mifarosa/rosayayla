import { defineConfig } from '@playwright/test';

// Smoke tests against the exported web build (run `pnpm build:web` first).
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:8090',
    viewport: { width: 420, height: 860 },
    launchOptions: process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command: 'node scripts/serve.mjs dist 8090',
    url: 'http://localhost:8090',
    reuseExistingServer: !process.env.CI,
  },
});
