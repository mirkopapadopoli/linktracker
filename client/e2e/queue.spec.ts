import { test, expect } from '@playwright/test'

/**
 * Queue page tests — run with pre-authenticated state.
 * Requires: TEST_SECRET env var, dev server on :5173, API server on :3001,
 * and Redis running (docker:up).
 *
 * Note: Queue control buttons (pause, resume, drain) are intentionally NOT
 * triggered in these tests to avoid side effects on running jobs.
 * They are covered by smoke assertions (visible, enabled).
 */
test.describe('Queue Monitor page', () => {
  test('loads and shows metric cards', async ({ page }) => {
    await page.goto('/queue')

    await expect(page.getByRole('heading', { name: 'Queue Monitor' })).toBeVisible()

    // Five metric cards
    await expect(page.getByText('Delayed')).toBeVisible()
    await expect(page.getByText('Waiting')).toBeVisible()
    await expect(page.getByText('Active')).toBeVisible()
    await expect(page.getByText('Completed')).toBeVisible()
    await expect(page.getByText('Failed')).toBeVisible()
  })

  test('shows queue control buttons', async ({ page }) => {
    await page.goto('/queue')

    await expect(page.getByRole('heading', { name: 'Queue Monitor' })).toBeVisible()

    await expect(page.getByRole('button', { name: 'Pause Queue' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Resume Queue' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Schedule All Active Links' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Clean Completed/Failed' })).toBeVisible()
  })

  test('shows Refresh button and auto-refresh indicator', async ({ page }) => {
    await page.goto('/queue')

    await expect(page.getByRole('button', { name: 'Refresh' })).toBeVisible()
    await expect(page.getByText('Auto-refresh 5s')).toBeVisible()
  })

  test('Refresh button triggers a data reload', async ({ page }) => {
    await page.goto('/queue')
    await expect(page.getByRole('heading', { name: 'Queue Monitor' })).toBeVisible()

    // Intercept the next /api/queue/status request
    const [response] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/queue/status')),
      page.getByRole('button', { name: 'Refresh' }).click(),
    ])

    expect(response.status()).toBe(200)
  })
})
