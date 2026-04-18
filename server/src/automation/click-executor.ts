import { chromium } from 'playwright-extra'
import StealthPlugin from 'puppeteer-extra-plugin-stealth'
import {
  MOBILE_USER_AGENTS,
  MOBILE_VIEWPORTS,
  weightedReferrer,
  randomItem,
} from './user-agents'
import { sampleDwellTimeMs, simulateReading } from './human-behavior'
import { rotateProxy, type RotationResult } from './proxy-rotator'
import { env } from '../config/env'

chromium.use(StealthPlugin())

export interface ClickConfig {
  url: string
  linkId: string
}

export interface ClickResult {
  success: boolean
  ip?: string
  userAgent: string
  referrer: string | null
  durationMs: number
  finalUrl?: string
  errorMessage?: string
}

export async function executeClick(config: ClickConfig): Promise<ClickResult> {
  const startedAt = Date.now()
  const userAgent = randomItem(MOBILE_USER_AGENTS)
  const referrer = weightedReferrer()

  const TIMEOUT_MS = 120_000

  const timeoutPromise: Promise<ClickResult> = new Promise((resolve) =>
    setTimeout(
      () =>
        resolve({
          success: false,
          userAgent,
          referrer,
          durationMs: Date.now() - startedAt,
          errorMessage: 'Click execution timed out after 60s',
        }),
      TIMEOUT_MS
    )
  )

  return Promise.race([_executeClick(config, startedAt, userAgent, referrer), timeoutPromise])
}

async function _executeClick(
  config: ClickConfig,
  startedAt: number,
  userAgent: string,
  referrer: string | null
): Promise<ClickResult> {
  const viewport = randomItem(MOBILE_VIEWPORTS)

  // Step 1: Rotate IP via AirProxy
  let rotation: RotationResult
  try {
    rotation = await rotateProxy()
    if (!rotation.success) {
      return {
        success: false,
        userAgent,
        referrer,
        durationMs: Date.now() - startedAt,
        errorMessage: `Proxy rotation failed: ${rotation.error}`,
      }
    }
  } catch (err: unknown) {
    return {
      success: false,
      userAgent,
      referrer,
      durationMs: Date.now() - startedAt,
      errorMessage: `Proxy rotation exception: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  // Step 2: Launch stealth browser with isolated context
  let browser
  let context
  let page

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
      ],
    })

    // Fresh isolated context — no shared cookies/cache/session
    context = await browser.newContext({
      userAgent,
      viewport,
      locale: 'it-IT',
      timezoneId: 'Europe/Rome',
      colorScheme: 'light',
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      proxy: {
        server: `http://${env.AIRPROXY_HOST}:${env.AIRPROXY_PORT}`,
        username: env.AIRPROXY_USERNAME,
        password: env.AIRPROXY_PASSWORD,
      },
      extraHTTPHeaders: {
        ...(referrer ? { Referer: referrer } : {}),
        'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
      },
    })

    page = await context.newPage()

    // Step 3: Navigate to target URL
    const response = await page.goto(config.url, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })

    const finalUrl = page.url()

    // Step 4: Human-like behavior — log-normal dwell with progressive scroll
    const dwellMs = sampleDwellTimeMs()
    await simulateReading(page, dwellMs)

    return {
      success: response?.ok() ?? false,
      ip: rotation.ip,
      userAgent,
      referrer,
      durationMs: Date.now() - startedAt,
      finalUrl,
    }
  } catch (err: unknown) {
    return {
      success: false,
      ip: rotation.ip,
      userAgent,
      referrer,
      durationMs: Date.now() - startedAt,
      errorMessage: err instanceof Error ? err.message : String(err),
    }
  } finally {
    // Step 5: Full cleanup — close page and context (wipes all cookies/cache/session)
    try { await page?.close() } catch { /* ignore */ }
    try { await context?.close() } catch { /* ignore */ }
    try { await browser?.close() } catch { /* ignore */ }
  }
}
