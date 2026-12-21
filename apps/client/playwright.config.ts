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
  webServer: [
    {
      // Game server for the online test (in-memory database, quick bots).
      command: 'npx tsx ../server/src/main.ts',
      url: 'http://127.0.0.1:2577/health',
      env: { PORT: '2577', DB_PATH: ':memory:', BOT_DELAY_MS: '150', LOG_LEVEL: 'warn' },
      reuseExistingServer: !process.env.CI,
    },
    {
      // Static web build; /ws/* is forwarded to the game server like Caddy does in production.
      command: 'node scripts/serve.mjs dist 8090',
      url: 'http://localhost:8090',
      env: { WS_PROXY_PORT: '2577' },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
