import { describe, it, expect, vi, afterEach } from 'vitest'
import { romeStartOfDay, getRomeHour } from './date'

afterEach(() => vi.useRealTimers())

describe('romeStartOfDay', () => {
  it('returns Rome midnight (UTC+2, summer) for a date in CEST', () => {
    // 2026-05-01 10:00 UTC = 12:00 Rome
    const input = new Date('2026-05-01T10:00:00Z')
    const result = romeStartOfDay(input)
    // Rome midnight 2026-05-01 = UTC 2026-04-30 22:00:00
    expect(result.toISOString()).toBe('2026-04-30T22:00:00.000Z')
  })

  it('returns Rome midnight (UTC+1, winter) for a date in CET', () => {
    // 2026-01-15 10:00 UTC = 11:00 Rome (CET)
    const input = new Date('2026-01-15T10:00:00Z')
    const result = romeStartOfDay(input)
    // Rome midnight 2026-01-15 = UTC 2026-01-14 23:00:00
    expect(result.toISOString()).toBe('2026-01-14T23:00:00.000Z')
  })

  it('uses current time when no argument passed', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-01T12:00:00Z'))
    const result = romeStartOfDay()
    expect(result.toISOString()).toBe('2026-04-30T22:00:00.000Z')
  })
})

describe('getRomeHour', () => {
  it('returns correct Rome hour for UTC+2 (summer)', () => {
    const date = new Date('2026-05-01T08:00:00Z') // 10:00 Rome
    expect(getRomeHour(date)).toBe(10)
  })

  it('returns correct Rome hour for UTC+1 (winter)', () => {
    const date = new Date('2026-01-15T08:00:00Z') // 09:00 Rome
    expect(getRomeHour(date)).toBe(9)
  })

  it('returns 0 at Rome midnight', () => {
    const romeMidnight = new Date('2026-04-30T22:00:00Z') // 00:00 Rome (UTC+2)
    expect(getRomeHour(romeMidnight)).toBe(0)
  })
})
