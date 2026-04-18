import type { Page } from 'playwright'

export function randomDelay(minMs = 500, maxMs = 3000): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs) + minMs)
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function randomScroll(page: Page): Promise<void> {
  const scrolls = Math.floor(Math.random() * 3) + 1
  for (let i = 0; i < scrolls; i++) {
    const scrollY = Math.floor(Math.random() * 400) + 100
    // Use string form to avoid Node.js DOM type conflicts
    await page.evaluate(`window.scrollBy({ top: ${scrollY}, behavior: 'smooth' })`)
    await randomDelay(300, 800)
  }
}

export async function humanSwipe(page: Page): Promise<void> {
  const viewport = page.viewportSize()
  if (!viewport) return
  const startX = viewport.width / 2 + (Math.random() - 0.5) * 100
  const startY = viewport.height * 0.7
  const endY = viewport.height * 0.3
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(startX, startY - (startY - endY) * (i / 10))
    await randomDelay(20, 50)
  }
  await page.mouse.up()
}

/**
 * Approximate N(0,1) via sum of 12 uniform samples (Central Limit Theorem).
 * Accurate enough for dwell time simulation purposes.
 */
function sampleStdNormal(): number {
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Math.random()
  return sum - 6
}

/**
 * Log-normal dwell time in milliseconds.
 * mu=3.555 (median ~35s), sigma=0.6 → 5th pct ~17s, 95th pct ~72s.
 * Clamped to [12_000, 75_000] ms to stay within 120s execution budget.
 */
export function sampleDwellTimeMs(): number {
  const mu = 3.555
  const sigma = 0.6
  const raw = Math.exp(mu + sigma * sampleStdNormal()) * 1000
  return Math.max(12_000, Math.min(75_000, raw))
}

/**
 * Simulate realistic reading behavior over the given dwell window.
 * - Initial pause (landing)
 * - Progressive scroll loop consuming ~70% of dwell time
 * - Optional humanSwipe at midpoint (40% probability)
 * - Final pause (before leaving)
 */
export async function simulateReading(page: Page, totalDwellMs: number): Promise<void> {
  // 1. Landing pause: 2–4s
  const landingMs = 2000 + Math.random() * 2000
  await randomDelay(landingMs, landingMs)

  // 2. Reading scroll loop: ~70% of remaining time
  const scrollBudgetMs = (totalDwellMs - landingMs) * 0.70
  const elapsed = { ms: 0 }
  let swipeDone = false

  while (elapsed.ms < scrollBudgetMs) {
    const scrollY = Math.floor(Math.random() * 350) + 80
    await page.evaluate(`window.scrollBy({ top: ${scrollY}, behavior: 'smooth' })`)

    // Pause proportional to scroll distance (simulates reading speed)
    const readMs = Math.floor(scrollY * 4 + Math.random() * 1500)
    await randomDelay(readMs, readMs)
    elapsed.ms += readMs + 100

    // humanSwipe at midpoint, once, 40% probability
    if (!swipeDone && elapsed.ms >= scrollBudgetMs * 0.45 && Math.random() < 0.4) {
      await humanSwipe(page)
      await randomDelay(400, 900)
      elapsed.ms += 650
      swipeDone = true
    }
  }

  // 3. Final pause before leaving: 1.5–4s
  await randomDelay(1500, 4000)
}
