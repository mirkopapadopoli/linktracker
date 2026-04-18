import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright E2E configuration for LinkTracker.
 *
 * Prerequisites before running tests:
 *   1. PostgreSQL and Redis must be running:  npm run docker:up  (from monorepo root)
 *   2. Server must be running:  npx tsx src/index.ts  (from server/)
 *   3. Client dev server must be running:  npx vite  (from client/)
 *   4. Set TEST_SECRET env var to the value of DASHBOARD_SECRET used by the server
 *
 * Run:  TEST_SECRET=mysecret npx playwright test
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'playwright-report/results.xml' }],
    ['list'],
  ],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /global\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/session.json',
      },
      dependencies: ['setup'],
      testIgnore: /login\.spec\.ts/,
    },
    {
      name: 'chromium-no-auth',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /login\.spec\.ts/,
    },
  ],
})
