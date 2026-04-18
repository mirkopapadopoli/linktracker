import { test, expect } from '@playwright/test'
import { LinksPage } from './pages/LinksPage'

/**
 * Links CRUD flow tests — run with pre-authenticated state.
 * Requires: TEST_SECRET env var, dev server on :5173, API server on :3001.
 *
 * Each test is independent. Tests that create data clean up after themselves
 * via the API to avoid polluting subsequent runs.
 */

const TEST_URL_BASE = 'https://e2e-test.example.com'

/** Helper: delete a link via the API directly (cleanup). */
async function deleteViaApi(request: import('@playwright/test').APIRequestContext, linkId: string) {
  await request.delete(`/api/links/${linkId}`, {
    headers: { Authorization: `Bearer ${process.env.TEST_SECRET}` },
  })
}

test.describe('Links page — Create link', () => {
  test('opens Add Link modal when button is clicked', async ({ page }) => {
    const linksPage = new LinksPage(page)
    await linksPage.goto()

    await linksPage.openAddModal()

    await expect(linksPage.modalUrlInput).toBeVisible()
    await expect(linksPage.modalTotalTargetInput).toBeVisible()
    await expect(linksPage.modalDailyRateInput).toBeVisible()
    await expect(linksPage.modalSaveBtn).toBeVisible()
    await expect(linksPage.modalCancelBtn).toBeVisible()
  })

  test('cancel button closes the modal without saving', async ({ page }) => {
    const linksPage = new LinksPage(page)
    await linksPage.goto()

    await linksPage.openAddModal()
    await linksPage.modalUrlInput.fill('https://should-not-be-saved.com')
    await linksPage.modalCancelBtn.click()

    await expect(linksPage.modal).not.toBeVisible()
  })

  test('creates a new link and shows it in the list', async ({ page, request }) => {
    const testUrl = `${TEST_URL_BASE}/create-${Date.now()}`
    const linksPage = new LinksPage(page)
    await linksPage.goto()

    await linksPage.openAddModal()
    await linksPage.fillModal({ url: testUrl, totalTarget: 500, dailyRate: 50 })
    await linksPage.saveModal()

    await linksPage.expectRowVisible(testUrl)

    // Cleanup
    const linkId = await linksPage.getLinkIdByUrl(testUrl)
    await deleteViaApi(request, linkId)
  })

  test('modal does not close if URL is empty (Save button disabled)', async ({ page }) => {
    const linksPage = new LinksPage(page)
    await linksPage.goto()

    await linksPage.openAddModal()
    // Leave URL blank — Save should be disabled
    await expect(linksPage.modalSaveBtn).toBeDisabled()
    // Modal stays open
    await expect(linksPage.modal).toBeVisible()
  })
})

test.describe('Links page — Toggle active/inactive', () => {
  test('toggles a link between active and paused', async ({ page, request }) => {
    // Create a link via API first
    const testUrl = `${TEST_URL_BASE}/toggle-${Date.now()}`
    const createRes = await request.post('/api/links', {
      headers: {
        Authorization: `Bearer ${process.env.TEST_SECRET}`,
        'Content-Type': 'application/json',
      },
      data: { url: testUrl, targetDaily: 10, totalTarget: 100 },
    })
    expect(createRes.ok()).toBeTruthy()
    const created = await createRes.json() as { data: { id: string; active: boolean } }
    const linkId = created.data.id

    try {
      const linksPage = new LinksPage(page)
      await linksPage.goto()
      await linksPage.expectRowVisible(testUrl)

      const toggleBtn = linksPage.toggleBtn(linkId)
      const initialText = await toggleBtn.textContent()

      // Click the toggle
      await toggleBtn.click()

      // Wait for the UI to reflect the change — the button text should change
      await expect(async () => {
        const newText = await toggleBtn.textContent()
        expect(newText).not.toBe(initialText)
      }).toPass({ timeout: 8_000 })
    } finally {
      await deleteViaApi(request, linkId)
    }
  })
})

test.describe('Links page — Delete link', () => {
  test('deletes a link and removes it from the list', async ({ page, request }) => {
    // Create a link via API
    const testUrl = `${TEST_URL_BASE}/delete-${Date.now()}`
    const createRes = await request.post('/api/links', {
      headers: {
        Authorization: `Bearer ${process.env.TEST_SECRET}`,
        'Content-Type': 'application/json',
      },
      data: { url: testUrl, targetDaily: 10, totalTarget: 100 },
    })
    expect(createRes.ok()).toBeTruthy()
    const created = await createRes.json() as { data: { id: string } }
    const linkId = created.data.id

    const linksPage = new LinksPage(page)
    await linksPage.goto()
    await linksPage.expectRowVisible(testUrl)

    // Accept the confirmation dialog
    page.once('dialog', (dialog) => dialog.accept())
    await linksPage.deleteBtn(linkId).click()

    await linksPage.expectRowGone(testUrl)
  })
})

test.describe('Links page — Edit link', () => {
  test('opens edit modal pre-populated with existing values', async ({ page, request }) => {
    const testUrl = `${TEST_URL_BASE}/edit-${Date.now()}`
    const createRes = await request.post('/api/links', {
      headers: {
        Authorization: `Bearer ${process.env.TEST_SECRET}`,
        'Content-Type': 'application/json',
      },
      data: { url: testUrl, targetDaily: 20, totalTarget: 200 },
    })
    expect(createRes.ok()).toBeTruthy()
    const created = await createRes.json() as { data: { id: string } }
    const linkId = created.data.id

    try {
      const linksPage = new LinksPage(page)
      await linksPage.goto()
      await linksPage.expectRowVisible(testUrl)

      await linksPage.editBtn(linkId).click()
      await expect(linksPage.modal).toBeVisible()

      // Modal should be pre-populated with the existing URL
      await expect(linksPage.modalUrlInput).toHaveValue(testUrl)
      await expect(linksPage.modalDailyRateInput).toHaveValue('20')
    } finally {
      await deleteViaApi(request, linkId)
    }
  })

  test('updates a link and reflects the change in the list', async ({ page, request }) => {
    const testUrl = `${TEST_URL_BASE}/edit-update-${Date.now()}`
    const updatedUrl = `${TEST_URL_BASE}/edited-${Date.now()}`
    const createRes = await request.post('/api/links', {
      headers: {
        Authorization: `Bearer ${process.env.TEST_SECRET}`,
        'Content-Type': 'application/json',
      },
      data: { url: testUrl, targetDaily: 20, totalTarget: 200 },
    })
    expect(createRes.ok()).toBeTruthy()
    const created = await createRes.json() as { data: { id: string } }
    const linkId = created.data.id

    try {
      const linksPage = new LinksPage(page)
      await linksPage.goto()
      await linksPage.expectRowVisible(testUrl)

      await linksPage.editBtn(linkId).click()
      await expect(linksPage.modal).toBeVisible()

      // Change the URL
      await linksPage.modalUrlInput.fill(updatedUrl)
      await linksPage.saveModal()

      // Updated URL should now appear in the list
      await linksPage.expectRowVisible(updatedUrl)
      await linksPage.expectRowGone(testUrl)
    } finally {
      await deleteViaApi(request, linkId)
    }
  })
})
