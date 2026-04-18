import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createTestApp, authHeader } from '../test/helpers'

// ── Mock Prisma ───────────────────────────────────────────────────────────────
vi.mock('../utils/prisma', () => ({
  prisma: {
    clickLog: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    link: {
      count: vi.fn(),
    },
  },
}))

// ── Mock BullMQ queue (required by app) ──────────────────────────────────────
vi.mock('../queue/click.producer', () => ({
  getQueuedCountsPerLink: vi.fn().mockResolvedValue({}),
  scheduleDripForLink: vi.fn().mockResolvedValue(5),
  cancelJobsForLink: vi.fn().mockResolvedValue(3),
  scheduleDripForAllLinks: vi.fn().mockResolvedValue(undefined),
  drainQueue: vi.fn().mockResolvedValue(0),
  getClickQueue: vi.fn().mockReturnValue({
    getWaitingCount: vi.fn().mockResolvedValue(0),
    getActiveCount: vi.fn().mockResolvedValue(0),
    getCompletedCount: vi.fn().mockResolvedValue(0),
    getFailedCount: vi.fn().mockResolvedValue(0),
    getDelayedCount: vi.fn().mockResolvedValue(0),
    pause: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn().mockResolvedValue(undefined),
    clean: vi.fn().mockResolvedValue([]),
  }),
}))

import { prisma } from '../utils/prisma'

let app: FastifyInstance

beforeAll(async () => { app = await createTestApp() })
afterAll(async () => { await app.close() })
beforeEach(() => { vi.clearAllMocks() })

// ── GET /api/stats ────────────────────────────────────────────────────────────
describe('GET /api/stats', () => {
  const sampleLogs = [
    {
      id: 'log-1',
      linkId: 'link-1',
      timestamp: new Date(),
      success: true,
      ipUsed: '1.2.3.4',
      userAgentUsed: 'ua',
      referrer: null,
      errorMessage: null,
      durationMs: 1200,
      link: { url: 'https://example.com' },
    },
  ]

  it('returns 200 with correct stats shape', async () => {
    vi.mocked(prisma.clickLog.count)
      .mockResolvedValueOnce(500)  // totalClicks
      .mockResolvedValueOnce(42)   // clicksToday
    vi.mocked(prisma.link.count).mockResolvedValue(3)
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue(sampleLogs as any)

    const res = await app.inject({ method: 'GET', url: '/api/stats', headers: authHeader() })
    expect(res.statusCode).toBe(200)

    const body = res.json()
    expect(body.data).toMatchObject({
      totalClicks: 500,
      clicksToday: 42,
      activeLinks: 3,
    })
    expect(Array.isArray(body.data.recentLogs)).toBe(true)
    expect(body.data.recentLogs).toHaveLength(1)
  })

  it('returns 200 with zeros when no data', async () => {
    vi.mocked(prisma.clickLog.count).mockResolvedValue(0)
    vi.mocked(prisma.link.count).mockResolvedValue(0)
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue([])

    const res = await app.inject({ method: 'GET', url: '/api/stats', headers: authHeader() })
    expect(res.statusCode).toBe(200)

    const body = res.json()
    expect(body.data.totalClicks).toBe(0)
    expect(body.data.clicksToday).toBe(0)
    expect(body.data.activeLinks).toBe(0)
    expect(body.data.recentLogs).toEqual([])
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/stats' })
    expect(res.statusCode).toBe(401)
  })

  it('queries totalClicks for successful clicks only', async () => {
    vi.mocked(prisma.clickLog.count).mockResolvedValue(0)
    vi.mocked(prisma.link.count).mockResolvedValue(0)
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue([])

    await app.inject({ method: 'GET', url: '/api/stats', headers: authHeader() })

    const calls = vi.mocked(prisma.clickLog.count).mock.calls
    // Both count calls should filter by success: true
    expect(calls[0][0]).toMatchObject({ where: { success: true } })
    expect(calls[1][0]).toMatchObject({ where: { success: true } })
  })

  it('limits recentLogs to 50', async () => {
    vi.mocked(prisma.clickLog.count).mockResolvedValue(0)
    vi.mocked(prisma.link.count).mockResolvedValue(0)
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue([])

    await app.inject({ method: 'GET', url: '/api/stats', headers: authHeader() })

    const findManyCall = vi.mocked(prisma.clickLog.findMany).mock.calls[0][0] as any
    expect(findManyCall.take).toBe(50)
    expect(findManyCall.orderBy).toMatchObject({ timestamp: 'desc' })
  })
})
