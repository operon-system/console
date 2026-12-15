import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5329';
const isCI = Boolean(process.env.CI);

export default defineConfig({
  expect: {
    timeout: 15_000,
  },
  forbidOnly: isCI,
  fullyParallel: true,
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], locale: 'en-US' },
    },
  ],
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  retries: isCI ? 2 : 0,
  testDir: './e2e',
  use: {
    baseURL,
    locale: 'en-US',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    video: 'retain-on-failure',
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command:
          'pnpm --filter @operon/workbench exec vite --mode development --port 5329 --strictPort',
        reuseExistingServer: !isCI,
        timeout: 60_000,
        url: baseURL,
      },
});
