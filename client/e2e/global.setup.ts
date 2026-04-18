import { test as setup, expect } from '@playwright/test'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const AUTH_FILE = path.join(__dirname, '.auth/session.json')

/**
 * Global setup: authenticates once and saves sessionStorage state.
 * All subsequent test files in the 'chromium' project reuse this state,
 * meaning they start already logged in.
 *
 * Requires TEST_SECRET env var to match the server's DASHBOARD_SECRET.
 */
setup('authenticate', async ({ page }) => {
  const secret = process.env.TEST_SECRET
  if (!secret) {
    throw new Error(
      'TEST_SECRET environment variable is not set. ' +
      'Run tests with:  TEST_SECRET=<your-dashboard-secret> npx playwright test'
    )
  }

  await page.goto('/')

  // Wait for the login form to appear
  await expect(page.getByTestId('login-form')).toBeVisible()

  // Fill in the secret and submit
  await page.getByTestId('login-secret-input').fill(secret)
  await page.getByTestId('login-submit-btn').click()

  // Confirm we are authenticated — sidebar should be visible
  await expect(page.getByTestId('sidebar')).toBeVisible({ timeout: 10_000 })

  // Persist storage state (sessionStorage is included in storageState)
  await page.context().storageState({ path: AUTH_FILE })
})
