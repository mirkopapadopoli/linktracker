import { type Page, type Locator, expect } from '@playwright/test'

export class LoginPage {
  readonly page: Page
  readonly form: Locator
  readonly secretInput: Locator
  readonly submitBtn: Locator
  readonly errorMsg: Locator

  constructor(page: Page) {
    this.page = page
    this.form = page.getByTestId('login-form')
    this.secretInput = page.getByTestId('login-secret-input')
    this.submitBtn = page.getByTestId('login-submit-btn')
    this.errorMsg = page.getByTestId('login-error')
  }

  async goto() {
    await this.page.goto('/')
  }

  async waitForForm() {
    await expect(this.form).toBeVisible()
  }

  async login(secret: string) {
    await this.secretInput.fill(secret)
    await this.submitBtn.click()
  }

  async expectError(message: string) {
    await expect(this.errorMsg).toBeVisible()
    await expect(this.errorMsg).toContainText(message)
  }

  async expectAuthenticated() {
    await expect(this.page.getByTestId('sidebar')).toBeVisible({ timeout: 10_000 })
  }
}
