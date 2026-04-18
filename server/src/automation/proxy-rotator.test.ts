import { describe, it, expect, vi, afterEach } from 'vitest'

process.env.DASHBOARD_SECRET = 'a'.repeat(32)
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.REDIS_URL = 'redis://localhost:6379'
process.env.AIRPROXY_ROTATE_URL = 'http://localhost:9999/rotate'

import { rotateProxy, rotateConfig } from '../automation/proxy-rotator'

// Disable retry delay to keep tests fast
rotateConfig.retryDelayMs = 0
rotateConfig.attempts = 1

// Helper: stub global fetch
function mockFetch(response: { ok: boolean; status?: number; text?: string }) {
  return vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status ?? 200,
    text: async () => response.text ?? '',
  }))
}

afterEach(() => { vi.unstubAllGlobals() })

describe('rotateProxy — IPv4 validation', () => {
  it('accepts valid IPv4 from JSON response', async () => {
    mockFetch({ ok: true, text: JSON.stringify({ ip: '192.168.1.1' }) })
    const result = await rotateProxy()
    expect(result.success).toBe(true)
    expect(result.ip).toBe('192.168.1.1')
  })

  it('accepts valid IPv4 from plain text response', async () => {
    mockFetch({ ok: true, text: '203.0.113.42' })
    const result = await rotateProxy()
    expect(result.success).toBe(true)
    expect(result.ip).toBe('203.0.113.42')
  })

  it('rejects invalid IPv4 with octets > 255 from JSON', async () => {
    mockFetch({ ok: true, text: JSON.stringify({ ip: '300.300.300.300' }) })
    const result = await rotateProxy()
    expect(result.success).toBe(true)
    expect(result.ip).toBeUndefined() // rejected
  })

  it('rejects invalid IPv4 with octets > 255 from plain text', async () => {
    mockFetch({ ok: true, text: '999.999.999.999' })
    const result = await rotateProxy()
    expect(result.success).toBe(true)
    expect(result.ip).toBeUndefined()
  })

  it('rejects IP with wrong number of octets', async () => {
    mockFetch({ ok: true, text: '192.168.1' })
    const result = await rotateProxy()
    expect(result.ip).toBeUndefined()
  })

  it('returns success:false when API returns non-200', async () => {
    mockFetch({ ok: false, status: 503 })
    const result = await rotateProxy()
    expect(result.success).toBe(false)
    expect(result.error).toContain('503')
  })

  it('returns success:false when fetch throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')))
    const result = await rotateProxy()
    expect(result.success).toBe(false)
    expect(result.error).toContain('Network error')
  })

  it('reads ip from new_ip field', async () => {
    mockFetch({ ok: true, text: JSON.stringify({ new_ip: '10.0.0.1' }) })
    const result = await rotateProxy()
    expect(result.ip).toBe('10.0.0.1')
  })

  it('reads ip from address field', async () => {
    mockFetch({ ok: true, text: JSON.stringify({ address: '172.16.0.5' }) })
    const result = await rotateProxy()
    expect(result.ip).toBe('172.16.0.5')
  })
})
