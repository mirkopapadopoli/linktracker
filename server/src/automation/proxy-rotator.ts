import { env } from '../config/env'

export interface RotationResult {
  success: boolean
  ip?: string
  error?: string
}

function isValidIPv4(ip: string): boolean {
  const parts = ip.split('.')
  if (parts.length !== 4) return false
  return parts.every((p) => {
    const n = Number(p)
    return Number.isInteger(n) && n >= 0 && n <= 255 && p === String(n)
  })
}

// Exported for test overrides
export const rotateConfig = {
  attempts: 3,
  retryDelayMs: 6000,
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseIp(text: string): string | undefined {
  try {
    const json = JSON.parse(text)
    const candidate = json.ip ?? json.new_ip ?? json.address
    if (typeof candidate === 'string' && isValidIPv4(candidate)) return candidate
  } catch {
    const ipMatch = text.match(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/)
    if (ipMatch && isValidIPv4(ipMatch[1])) return ipMatch[1]
  }
  return undefined
}

// Concurrent workers share one rotation result to avoid 429 throttling.
// AirProxy enforces a 5s minimum interval between change_ip calls per proxy.
let rotationLock: Promise<RotationResult> | null = null

export async function rotateProxy(): Promise<RotationResult> {
  // No rotate URL configured — skip rotation, proxy auth handled by Playwright
  if (!env.AIRPROXY_ROTATE_URL) {
    return { success: true }
  }

  if (rotationLock) {
    // Another worker is rotating — wait for it and reuse the result
    return rotationLock
  }

  rotationLock = _doRotate().finally(() => {
    rotationLock = null
  })

  return rotationLock
}

async function _doRotate(): Promise<RotationResult> {
  let lastError: string | undefined

  for (let attempt = 1; attempt <= rotateConfig.attempts; attempt++) {
    try {
      const res = await fetch(env.AIRPROXY_ROTATE_URL!, {
        method: 'GET',
        // AirProxy change_ip with async=false can take up to 165s per docs,
        // but 30s covers the typical case without hanging forever
        signal: AbortSignal.timeout(30000),
      })

      if (res.status === 429) {
        const retryAfterSec = Number(res.headers.get('Retry-After') ?? rotateConfig.retryDelayMs / 1000)
        lastError = `Rotation throttled (429), retry after ${retryAfterSec}s`
        if (attempt < rotateConfig.attempts) {
          await sleep(retryAfterSec * 1000)
          continue
        }
        return { success: false, error: lastError }
      }

      if (!res.ok) {
        lastError = `Rotation API returned HTTP ${res.status}`
        if (attempt < rotateConfig.attempts) {
          await sleep(rotateConfig.retryDelayMs)
          continue
        }
        return { success: false, error: lastError }
      }

      const text = await res.text()
      return { success: true, ip: parseIp(text) }
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : 'Unknown error during proxy rotation'
      if (attempt < rotateConfig.attempts) {
        await sleep(rotateConfig.retryDelayMs)
      }
    }
  }

  return { success: false, error: lastError }
}
