import { type Page, type Locator, expect } from '@playwright/test'

export class LinksPage {
  readonly page: Page
  readonly addLinkBtn: Locator

  // Modal
  readonly modal: Locator
  readonly modalUrlInput: Locator
  readonly modalTotalTargetInput: Locator
  readonly modalDailyRateInput: Locator
  readonly modalSaveBtn: Locator
  readonly modalCancelBtn: Locator
  readonly modalError: Locator

  // Empty state
  readonly emptyState: Locator

  constructor(page: Page) {
    this.page = page
    this.addLinkBtn = page.getByTestId('add-link-btn')

    this.modal = page.getByTestId('link-modal')
    this.modalUrlInput = page.getByTestId('modal-url-input')
    this.modalTotalTargetInput = page.getByTestId('modal-total-target-input')
    this.modalDailyRateInput = page.getByTestId('modal-daily-rate-input')
    this.modalSaveBtn = page.getByTestId('modal-save-btn')
    this.modalCancelBtn = page.getByTestId('modal-cancel-btn')
    this.modalError = page.getByTestId('modal-error')

    this.emptyState = page.getByTestId('links-empty-state')
  }

  async goto() {
    await this.page.goto('/links')
  }

  async waitForPageReady() {
    // Wait until either the table or the empty state is visible (data loaded)
    await Promise.race([
      this.emptyState.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => null),
      this.page.locator('table').waitFor({ state: 'visible', timeout: 10_000 }).catch(() => null),
    ])
  }

  async openAddModal() {
    await this.addLinkBtn.click()
    await expect(this.modal).toBeVisible()
  }

  async fillModal(data: { url: string; totalTarget?: number; dailyRate?: number }) {
    await this.modalUrlInput.fill(data.url)
    if (data.totalTarget !== undefined) {
      await this.modalTotalTargetInput.fill(String(data.totalTarget))
    }
    if (data.dailyRate !== undefined) {
      await this.modalDailyRateInput.fill(String(data.dailyRate))
    }
  }

  async saveModal() {
    await this.modalSaveBtn.click()
    // Wait for the modal to close
    await expect(this.modal).not.toBeVisible({ timeout: 10_000 })
  }

  /** Returns the row locator for a link whose URL contains the given string. */
  rowByUrl(urlSubstring: string): Locator {
    return this.page.locator('tr').filter({ hasText: urlSubstring })
  }

  /** Returns the edit button for a given link id. */
  editBtn(linkId: string): Locator {
    return this.page.getByTestId(`edit-link-btn-${linkId}`)
  }

  /** Returns the delete button for a given link id. */
  deleteBtn(linkId: string): Locator {
    return this.page.getByTestId(`delete-link-btn-${linkId}`)
  }

  /** Returns the toggle button for a given link id. */
  toggleBtn(linkId: string): Locator {
    return this.page.getByTestId(`toggle-link-btn-${linkId}`)
  }

  /** Waits until a row containing urlSubstring is visible in the table. */
  async expectRowVisible(urlSubstring: string) {
    await expect(this.rowByUrl(urlSubstring)).toBeVisible({ timeout: 10_000 })
  }

  /** Waits until no row containing urlSubstring is present in the table. */
  async expectRowGone(urlSubstring: string) {
    await expect(this.rowByUrl(urlSubstring)).not.toBeVisible({ timeout: 10_000 })
  }

  /**
   * Intercepts the links API response to extract a link id by URL.
   * Useful when tests need to interact with action buttons that embed the id.
   */
  async getLinkIdByUrl(urlSubstring: string): Promise<string> {
    const response = await this.page.request.get('/api/links', {
      headers: {
        Authorization: `Bearer ${process.env.TEST_SECRET}`,
      },
    })
    const body = await response.json() as { data: Array<{ id: string; url: string }> }
    const link = body.data.find((l) => l.url.includes(urlSubstring))
    if (!link) throw new Error(`No link found with URL containing "${urlSubstring}"`)
    return link.id
  }
}
