import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createTestApp, authHeader } from '../test/helpers'

// ── Env vars required by env.ts ───────────────────────────────────────────────
process.env.AIRPROXY_ROTATE_URL = 'http://localhost:9999/rotate'
process.env.AIRPROXY_HOST = 'localhost'
process.env.AIRPROXY_PORT = '8080'
process.env.AIRPROXY_USERNAME = 'user'
process.env.AIRPROXY_PASSWORD = 'pass'

// ── Mock Prisma (required by app) ─────────────────────────────────────────────
vi.mock('../utils/prisma', () => ({
  prisma: {
    link: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    clickLog: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    linkEvent: {
      create: vi.fn().mockResolvedValue({}),
      findFirst: vi.fn().mockResolvedValue(null),
    },
  },
}))

// ── Mock BullMQ queue ─────────────────────────────────────────────────────────
// Use vi.hoisted() so the object is available inside the vi.mock factory (which is hoisted)
const mockQueue = vi.hoisted(() => ({
  getWaitingCount: vi.fn().mockResolvedValue(10),
  getActiveCount: vi.fn().mockResolvedValue(2),
  getCompletedCount: vi.fn().mockResolvedValue(500),
  getFailedCount: vi.fn().mockResolvedValue(3),
  getDelayedCount: vi.fn().mockResolvedValue(150),
  pause: vi.fn().mockResolvedValue(undefined),
  resume: vi.fn().mockResolvedValue(undefined),
  clean: vi.fn().mockResolvedValue([]),
}))

vi.mock('../queue/click.producer', () => ({
  getQueuedCountsPerLink: vi.fn().mockResolvedValue({}),
  scheduleDripForLink: vi.fn().mockResolvedValue(5),
  cancelJobsForLink: vi.fn().mockResolvedValue(3),
  scheduleDripForAllLinks: vi.fn().mockResolvedValue(undefined),
  drainQueue: vi.fn().mockResolvedValue(42),
  getClickQueue: vi.fn().mockReturnValue(mockQueue),
}))

import {
  getClickQueue,
  scheduleDripForLink,
  cancelJobsForLink,
  scheduleDripForAllLinks,
  drainQueue,
} from '../queue/click.producer'

let app: FastifyInstance

beforeAll(async () => { app = await createTestApp() })
afterAll(async () => { await app.close() })
beforeEach(() => { vi.clearAllMocks() })

// Reset mock return values after clearAllMocks
beforeEach(() => {
  mockQueue.getWaitingCount.mockResolvedValue(10)
  mockQueue.getActiveCount.mockResolvedValue(2)
  mockQueue.getCompletedCount.mockResolvedValue(500)
  mockQueue.getFailedCount.mockResolvedValue(3)
  mockQueue.getDelayedCount.mockResolvedValue(150)
  mockQueue.pause.mockResolvedValue(undefined)
  mockQueue.resume.mockResolvedValue(undefined)
  mockQueue.clean.mockResolvedValue([])
  vi.mocked(getClickQueue).mockReturnValue(mockQueue as any)
  vi.mocked(scheduleDripForLink).mockResolvedValue(5)
  vi.mocked(cancelJobsForLink).mockResolvedValue(3)
  vi.mocked(scheduleDripForAllLinks).mockResolvedValue(undefined)
  vi.mocked(drainQueue).mockResolvedValue(42)
})

// ── GET /api/queue/status ─────────────────────────────────────────────────────
describe('GET /api/queue/status', () => {
  it('returns 200 with all queue counts', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/queue/status', headers: authHeader() })
    expect(res.statusCode).toBe(200)

    const body = res.json()
    expect(body.data).toMatchObject({
      waiting: 10,
      active: 2,
      completed: 500,
      failed: 3,
      delayed: 150,
    })
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/queue/status' })
    expect(res.statusCode).toBe(401)
  })
})

// ── POST /api/queue/pause ─────────────────────────────────────────────────────
describe('POST /api/queue/pause', () => {
  it('returns 200 with paused: true', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/pause', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ paused: true })
    expect(mockQueue.pause).toHaveBeenCalledOnce()
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/pause' })
    expect(res.statusCode).toBe(401)
  })
})

// ── POST /api/queue/resume ────────────────────────────────────────────────────
describe('POST /api/queue/resume', () => {
  it('returns 200 with paused: false', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/resume', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ paused: false })
    expect(mockQueue.resume).toHaveBeenCalledOnce()
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/resume' })
    expect(res.statusCode).toBe(401)
  })
})

// ── POST /api/queue/clean ─────────────────────────────────────────────────────
describe('POST /api/queue/clean', () => {
  it('returns 200 with cleaned: true and calls clean twice', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/clean', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ cleaned: true })
    // Called once for 'completed', once for 'failed'
    expect(mockQueue.clean).toHaveBeenCalledTimes(2)
    expect(mockQueue.clean).toHaveBeenCalledWith(0, 10000, 'completed')
    expect(mockQueue.clean).toHaveBeenCalledWith(0, 10000, 'failed')
  })
})

// ── POST /api/queue/drain ─────────────────────────────────────────────────────
describe('POST /api/queue/drain', () => {
  it('returns 200 with removed count', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/drain', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ removed: 42 })
    expect(vi.mocked(drainQueue)).toHaveBeenCalledOnce()
  })
})

// ── POST /api/queue/schedule-all ─────────────────────────────────────────────
describe('POST /api/queue/schedule-all', () => {
  it('returns 200 with ok: true', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/schedule-all', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ ok: true })
    expect(vi.mocked(scheduleDripForAllLinks)).toHaveBeenCalledOnce()
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/queue/schedule-all' })
    expect(res.statusCode).toBe(401)
  })
})

// ── POST /api/links/:id/schedule ─────────────────────────────────────────────
describe('POST /api/links/:id/schedule', () => {
  it('returns 200 with scheduled count', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links/link-1/schedule',
      headers: authHeader(),
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ scheduled: 5 })
    expect(vi.mocked(scheduleDripForLink)).toHaveBeenCalledWith('link-1')
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/links/link-1/schedule' })
    expect(res.statusCode).toBe(401)
  })
})

// ── POST /api/links/:id/stop ──────────────────────────────────────────────────
describe('POST /api/links/:id/stop', () => {
  it('returns 200 with cancelled count', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links/link-1/stop',
      headers: authHeader(),
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ cancelled: 3 })
    expect(vi.mocked(cancelJobsForLink)).toHaveBeenCalledWith('link-1')
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/links/link-1/stop' })
    expect(res.statusCode).toBe(401)
  })
})
