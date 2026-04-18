import { test, expect } from '@playwright/test'
import { LoginPage } from './pages/LoginPage'

/**
 * Login flow tests — run WITHOUT pre-authenticated state.
 * Mapped to the 'chromium-no-auth' project in playwright.config.ts.
 *
 * Requires: TEST_SECRET env var, dev server on :5173, API server on :3001.
 */
test.describe('Login flow', () => {
  test('shows login form when no session exists', async ({ page }) => {
    const loginPage = new LoginPage(page)
    await loginPage.goto()
    await loginPage.waitForForm()

    await expect(loginPage.secretInput).toBeVisible()
    await expect(loginPage.submitBtn).toBeVisible()
    await expect(loginPage.submitBtn).toHaveText('Accedi')
  })

  test('shows error message for wrong secret', async ({ page }) => {
    const loginPage = new LoginPage(page)
    await loginPage.goto()
    await loginPage.waitForForm()

    await loginPage.login('definitely-wrong-secret-xyz')

    await loginPage.expectError('Secret non valido')
    // Should still be on the login form
    await expect(loginPage.form).toBeVisible()
  })

  test('authenticates successfully with correct secret', async ({ page }) => {
    const secret = process.env.TEST_SECRET
    if (!secret) test.skip(true, 'TEST_SECRET not set')

    const loginPage = new LoginPage(page)
    await loginPage.goto()
    await loginPage.waitForForm()

    await loginPage.login(secret!)

    await loginPage.expectAuthenticated()
    // Sidebar navigation links should all be visible
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Links' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Queue' })).toBeVisible()
  })
})
