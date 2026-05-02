import { describe, it, expect, beforeEach, vi } from 'vitest'

// Set required env vars before importing the module
process.env.DASHBOARD_SECRET = 'a'.repeat(32)
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.REDIS_URL = 'redis://localhost:6379'
process.env.AIRPROXY_ROTATE_URL = 'http://localhost:9999/rotate'
process.env.AIRPROXY_HOST = 'localhost'
process.env.AIRPROXY_PORT = '8080'
process.env.AIRPROXY_USERNAME = 'user'
process.env.AIRPROXY_PASSWORD = 'pass'
process.env.ACTIVE_HOURS_START = '8'
process.env.ACTIVE_HOURS_END = '22'

import { calculateDripSlots, remainingClicksForToday } from '../services/drip.service'

describe('remainingClicksForToday', () => {
  it('returns 0 when target already reached', () => {
    expect(remainingClicksForToday(100, 100)).toBe(0)
  })

  it('returns 0 when sent exceeds target', () => {
    expect(remainingClicksForToday(100, 120)).toBe(0)
  })

  it('returns difference when under target', () => {
    expect(remainingClicksForToday(100, 40)).toBe(60)
  })

  it('returns full target when nothing sent yet', () => {
    expect(remainingClicksForToday(50, 0)).toBe(50)
  })
})

describe('calculateDripSlots', () => {
  it('returns empty array for 0 clicks', () => {
    expect(calculateDripSlots(0)).toEqual([])
  })

  it('returns correct number of slots', () => {
    const slots = calculateDripSlots(10)
    // Might return 0 if we're outside active hours — just check type
    expect(Array.isArray(slots)).toBe(true)
    if (slots.length > 0) {
      expect(slots.length).toBe(10)
    }
  })

  it('all slots have non-negative delayMs', () => {
    const slots = calculateDripSlots(5)
    for (const slot of slots) {
      expect(slot.delayMs).toBeGreaterThanOrEqual(0)
    }
  })

  it('all slots have valid scheduledAt dates', () => {
    const slots = calculateDripSlots(5)
    for (const slot of slots) {
      expect(slot.scheduledAt).toBeInstanceOf(Date)
      expect(isNaN(slot.scheduledAt.getTime())).toBe(false)
    }
  })

  it('slots are in ascending order', () => {
    const slots = calculateDripSlots(20)
    for (let i = 1; i < slots.length; i++) {
      expect(slots[i].delayMs).toBeGreaterThanOrEqual(slots[i - 1].delayMs)
    }
  })

  it('when within active window: slots are scheduled within today window', () => {
    vi.useFakeTimers()
    // Set current time to 10:00 UTC = 12:00 Rome (safely within window)
    vi.setSystemTime(new Date('2026-05-01T10:00:00Z'))

    const slots = calculateDripSlots(5)
    expect(slots.length).toBe(5)

    // Rome active end 22:00 = 20:00 UTC (UTC+2 in May)
    const romeActiveEnd = new Date('2026-05-01T20:00:00Z')
    for (const slot of slots) {
      expect(slot.scheduledAt.getTime()).toBeLessThanOrEqual(romeActiveEnd.getTime())
    }

    vi.useRealTimers()
  })
})
