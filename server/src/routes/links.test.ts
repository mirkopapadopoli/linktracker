import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createTestApp, authHeader } from '../test/helpers'

// ── Mock Prisma ───────────────────────────────────────────────────────────────
vi.mock('../utils/prisma', () => ({
  prisma: {
    link: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    clickLog: {
      findMany: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
    },
    linkEvent: {
      create: vi.fn().mockResolvedValue({}),
      findFirst: vi.fn().mockResolvedValue(null),
    },
  },
}))

// ── Mock BullMQ queue ─────────────────────────────────────────────────────────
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

// ── Sample data ───────────────────────────────────────────────────────────────
const sampleLink = {
  id: 'link-1',
  url: 'https://example.com',
  targetDaily: 100,
  totalTarget: 0,
  active: true,
  createdAt: new Date('2026-01-01'),
  _count: { logs: 5 },
  logs: [],
}

let app: FastifyInstance

beforeAll(async () => { app = await createTestApp() })
afterAll(async () => { await app.close() })
beforeEach(() => { vi.clearAllMocks() })

// ── GET /api/links ────────────────────────────────────────────────────────────
describe('GET /api/links', () => {
  it('returns 200 with link list', async () => {
    vi.mocked(prisma.link.findMany).mockResolvedValue([sampleLink] as any)

    const res = await app.inject({ method: 'GET', url: '/api/links', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.data).toHaveLength(1)
    expect(body.data[0].id).toBe('link-1')
    expect(body.data[0].sentToday).toBe(0)
    expect(body.data[0].queuedJobs).toBe(0)
  })

  it('returns 200 with empty list when no links', async () => {
    vi.mocked(prisma.link.findMany).mockResolvedValue([])
    const res = await app.inject({ method: 'GET', url: '/api/links', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toEqual([])
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/links' })
    expect(res.statusCode).toBe(401)
  })
})

// ── GET /api/links/:id ────────────────────────────────────────────────────────
describe('GET /api/links/:id', () => {
  it('returns 200 with link data', async () => {
    vi.mocked(prisma.link.findUnique).mockResolvedValue(sampleLink as any)
    vi.mocked(prisma.clickLog.count).mockResolvedValue(3)

    const res = await app.inject({ method: 'GET', url: '/api/links/link-1', headers: authHeader() })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.id).toBe('link-1')
  })

  it('returns 404 when link not found', async () => {
    vi.mocked(prisma.link.findUnique).mockResolvedValue(null)
    const res = await app.inject({ method: 'GET', url: '/api/links/does-not-exist', headers: authHeader() })
    expect(res.statusCode).toBe(404)
    expect(res.json()).toMatchObject({ error: 'Link not found' })
  })
})

// ── POST /api/links ───────────────────────────────────────────────────────────
describe('POST /api/links', () => {
  it('creates a link with valid data', async () => {
    const created = { ...sampleLink, _count: undefined, logs: undefined }
    vi.mocked(prisma.link.create).mockResolvedValue(created as any)

    const res = await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'https://example.com', targetDaily: 50, totalTarget: 500 },
    })
    expect(res.statusCode).toBe(201)
    expect(res.json().data.url).toBe('https://example.com')
  })

  it('returns 400 when URL is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { targetDaily: 50, totalTarget: 500 },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toBe('Validation error')
  })

  it('returns 400 when URL has no protocol (no https://)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'example.com', targetDaily: 50, totalTarget: 500 },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toBe('Validation error')
  })

  it('returns 400 when targetDaily is 0 (min is 1)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'https://example.com', targetDaily: 0, totalTarget: 0 },
    })
    expect(res.statusCode).toBe(400)
  })

  it('returns 400 when targetDaily exceeds max (100000)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'https://example.com', targetDaily: 999999, totalTarget: 0 },
    })
    expect(res.statusCode).toBe(400)
  })

  it('uses default targetDaily=100 when not provided', async () => {
    const created = { ...sampleLink, targetDaily: 100, _count: undefined, logs: undefined }
    vi.mocked(prisma.link.create).mockResolvedValue(created as any)

    await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'https://example.com' },
    })

    const callArgs = vi.mocked(prisma.link.create).mock.calls[0][0]
    expect(callArgs.data.targetDaily).toBe(100)
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/links',
      headers: { 'Content-Type': 'application/json' },
      payload: { url: 'https://example.com' },
    })
    expect(res.statusCode).toBe(401)
  })
})

// ── PUT /api/links/:id ────────────────────────────────────────────────────────
describe('PUT /api/links/:id', () => {
  it('updates URL successfully', async () => {
    const updated = { ...sampleLink, url: 'https://new-url.com', _count: undefined, logs: undefined }
    vi.mocked(prisma.link.findUnique).mockResolvedValue(sampleLink as any)
    vi.mocked(prisma.link.update).mockResolvedValue(updated as any)

    const res = await app.inject({
      method: 'PUT',
      url: '/api/links/link-1',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'https://new-url.com' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.url).toBe('https://new-url.com')
  })

  it('toggles active to false', async () => {
    const updated = { ...sampleLink, active: false, _count: undefined, logs: undefined }
    vi.mocked(prisma.link.findUnique).mockResolvedValue(sampleLink as any)
    vi.mocked(prisma.link.update).mockResolvedValue(updated as any)

    const res = await app.inject({
      method: 'PUT',
      url: '/api/links/link-1',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { active: false },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.active).toBe(false)
  })

  it('toggles active to true', async () => {
    const updated = { ...sampleLink, active: true, _count: undefined, logs: undefined }
    vi.mocked(prisma.link.findUnique).mockResolvedValue(sampleLink as any)
    vi.mocked(prisma.link.update).mockResolvedValue(updated as any)

    const res = await app.inject({
      method: 'PUT',
      url: '/api/links/link-1',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { active: true },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.active).toBe(true)
  })

  it('returns 400 when URL has no protocol', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/links/link-1',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { url: 'example.com' },
    })
    expect(res.statusCode).toBe(400)
  })

  it('returns 400 for invalid targetDaily', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/links/link-1',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      payload: { targetDaily: -5 },
    })
    expect(res.statusCode).toBe(400)
  })
})

// ── DELETE /api/links/:id ─────────────────────────────────────────────────────
describe('DELETE /api/links/:id', () => {
  it('deletes a link and returns 204', async () => {
    vi.mocked(prisma.link.delete).mockResolvedValue(sampleLink as any)

    const res = await app.inject({
      method: 'DELETE',
      url: '/api/links/link-1',
      headers: authHeader(),
    })
    expect(res.statusCode).toBe(204)
    expect(vi.mocked(prisma.link.delete)).toHaveBeenCalledWith({
      where: { id: 'link-1' },
    })
  })

  it('returns 401 without token', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/links/link-1' })
    expect(res.statusCode).toBe(401)
  })
})

// ── GET /api/links/:id/logs ───────────────────────────────────────────────────
describe('GET /api/links/:id/logs', () => {
  const sampleLogs = [
    { id: 'log-1', linkId: 'link-1', timestamp: new Date(), success: true, ipUsed: '1.2.3.4', userAgentUsed: 'ua', referrer: null, errorMessage: null, durationMs: 1200 },
  ]

  it('returns 200 with log list', async () => {
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue(sampleLogs as any)

    const res = await app.inject({
      method: 'GET',
      url: '/api/links/link-1/logs',
      headers: authHeader(),
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toHaveLength(1)
  })

  it('respects limit query param (max 200)', async () => {
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue([])

    await app.inject({
      method: 'GET',
      url: '/api/links/link-1/logs?limit=500',
      headers: authHeader(),
    })

    const callArgs = vi.mocked(prisma.clickLog.findMany).mock.calls[0][0] as any
    expect(callArgs.take).toBe(200) // capped at 200
  })

  it('respects offset query param', async () => {
    vi.mocked(prisma.clickLog.findMany).mockResolvedValue([])

    await app.inject({
      method: 'GET',
      url: '/api/links/link-1/logs?offset=50',
      headers: authHeader(),
    })

    const callArgs = vi.mocked(prisma.clickLog.findMany).mock.calls[0][0] as any
    expect(callArgs.skip).toBe(50)
  })
})
