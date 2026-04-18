import { test, expect } from '@playwright/test'
import { DashboardPage } from './pages/DashboardPage'

/**
 * Dashboard page tests — run with pre-authenticated state.
 * Requires: TEST_SECRET env var, dev server on :5173, API server on :3001.
 */
test.describe('Dashboard page', () => {
  test('loads and shows stat cards', async ({ page }) => {
    const dashboard = new DashboardPage(page)
    await dashboard.goto()
    await dashboard.waitForPageReady()

    // Three stat cards should be visible
    await expect(page.getByText('Total Clicks')).toBeVisible()
    await expect(page.getByText('Clicks Today')).toBeVisible()
    await expect(page.getByText('Active Links')).toBeVisible()
  })

  test('shows Live Activity section', async ({ page }) => {
    const dashboard = new DashboardPage(page)
    await dashboard.goto()
    await dashboard.waitForPageReady()

    await expect(page.getByText('Live Activity')).toBeVisible()
  })

  test('sidebar navigation is present and links are correct', async ({ page }) => {
    const dashboard = new DashboardPage(page)
    await dashboard.goto()
    await dashboard.waitForPageReady()

    const sidebar = page.getByTestId('sidebar')
    await expect(sidebar).toBeVisible()

    await expect(sidebar.getByRole('link', { name: 'Dashboard' })).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Links' })).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Queue' })).toBeVisible()
  })

  test('navigates to Links page from sidebar', async ({ page }) => {
    const dashboard = new DashboardPage(page)
    await dashboard.goto()
    await dashboard.waitForPageReady()

    await page.getByTestId('sidebar').getByRole('link', { name: 'Links' }).click()

    await expect(page).toHaveURL('/links')
    await expect(page.getByRole('heading', { name: 'Links' })).toBeVisible()
  })

  test('navigates to Queue page from sidebar', async ({ page }) => {
    const dashboard = new DashboardPage(page)
    await dashboard.goto()
    await dashboard.waitForPageReady()

    await page.getByTestId('sidebar').getByRole('link', { name: 'Queue' }).click()

    await expect(page).toHaveURL('/queue')
    await expect(page.getByRole('heading', { name: 'Queue Monitor' })).toBeVisible()
  })
})
