import { type Page, type Locator, expect } from '@playwright/test'

export class DashboardPage {
  readonly page: Page
  readonly heading: Locator
  readonly sidebar: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole('heading', { name: 'Dashboard' })
    this.sidebar = page.getByTestId('sidebar')
  }

  async goto() {
    await this.page.goto('/')
  }

  async waitForPageReady() {
    await expect(this.heading).toBeVisible({ timeout: 10_000 })
  }
}
