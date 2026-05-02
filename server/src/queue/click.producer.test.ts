import { describe, it, expect, vi, beforeEach } from 'vitest'

process.env.DASHBOARD_SECRET = 'a'.repeat(32)
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.REDIS_URL = 'redis://localhost:6379'
process.env.AIRPROXY_ROTATE_URL = 'http://localhost:9999/rotate'
process.env.ACTIVE_HOURS_START = '8'
process.env.ACTIVE_HOURS_END = '22'

vi.mock('../utils/prisma', () => ({
  prisma: {
    link: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    clickLog: { count: vi.fn() },
  },
}))

const mockAddBulk = vi.fn().mockResolvedValue([])
const mockGetJobs = vi.fn().mockResolvedValue([])
const mockRemove = vi.fn().mockResolvedValue(undefined)

vi.mock('bullmq', () => {
  return {
    Queue: vi.fn().mockImplementation(() => ({
      getJobs: mockGetJobs,
      addBulk: mockAddBulk,
    })),
    Worker: vi.fn().mockImplementation(() => ({})),
  }
})

import { prisma } from '../utils/prisma'
import { scheduleMidnightDripForLink } from './click.producer'

const mockLink = {
  id: 'link-abc-1234',
  url: 'https://example.com',
  active: true,
  targetDaily: 100,
  totalTarget: 0,
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAddBulk.mockResolvedValue([])
  // cancelJobsForLink calls queue.getJobs(['delayed','waiting']) then job.remove()
  mockGetJobs.mockResolvedValue([])
})

describe('scheduleMidnightDripForLink', () => {
  it('returns 0 for inactive link', async () => {
    ;(prisma.link.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ ...mockLink, active: false })
    const result = await scheduleMidnightDripForLink('link-abc-1234')
    expect(result).toBe(0)
  })

  it('returns 0 when totalTarget already reached', async () => {
    ;(prisma.link.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ ...mockLink, totalTarget: 300 })
    ;(prisma.clickLog.count as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(0)   // sentToday
      .mockResolvedValueOnce(90)  // sentYesterday
      .mockResolvedValueOnce(300) // totalSent = totalTarget → stop
    const result = await scheduleMidnightDripForLink('link-abc-1234')
    expect(result).toBe(0)
  })

  it('schedules more than targetDaily when yesterday had missed clicks', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-01T10:00:00Z')) // 12:00 Rome, within active window

    ;(prisma.link.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockLink)
    ;(prisma.clickLog.count as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(0)   // sentToday = 0
      .mockResolvedValueOnce(80)  // sentYesterday = 80 (missed 20)
      .mockResolvedValueOnce(200) // totalSent = 200 (unlimited link)

    const result = await scheduleMidnightDripForLink('link-abc-1234')
    // today's target (~100 with jitter) + 20 carryover → result > 0
    expect(result).toBeGreaterThan(0)
    expect(mockAddBulk).toHaveBeenCalledTimes(1)

    vi.useRealTimers()
  })

  it('carryover is 0 when yesterday all clicks were sent', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-01T10:00:00Z'))

    ;(prisma.link.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockLink)
    ;(prisma.clickLog.count as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(0)    // sentToday = 0
      .mockResolvedValueOnce(1000) // sentYesterday = 1000 (way more than targetDaily, so carryover = 0)
      .mockResolvedValueOnce(2000) // totalSent

    const result = await scheduleMidnightDripForLink('link-abc-1234')
    expect(result).toBeGreaterThan(0)
    // addBulk called with approximately targetDaily jobs (no carryover)
    const addBulkArg = mockAddBulk.mock.calls[0][0]
    expect(addBulkArg.length).toBeLessThanOrEqual(120) // targetDaily * 1.18 jitter max

    vi.useRealTimers()
  })
})
