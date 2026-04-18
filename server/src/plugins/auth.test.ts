import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createTestApp, authHeader, SECRET } from '../test/helpers'
import type { FastifyInstance } from 'fastify'

let app: FastifyInstance

beforeAll(async () => { app = await createTestApp() })
afterAll(async () => { await app.close() })

describe('Auth plugin', () => {
  it('allows /health without token', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' })
    expect(res.statusCode).toBe(200)
  })

  it('allows non-api routes without token', async () => {
    const res = await app.inject({ method: 'GET', url: '/unknown-route' })
    // 404 is fine — no auth rejection (401)
    expect(res.statusCode).not.toBe(401)
  })

  it('rejects /api/* with no token', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/stats' })
    expect(res.statusCode).toBe(401)
    expect(res.json()).toMatchObject({ error: 'Unauthorized' })
  })

  it('rejects /api/* with wrong token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/stats',
      headers: { Authorization: 'Bearer wrongtoken' },
    })
    expect(res.statusCode).toBe(401)
  })

  it('rejects /api/* with malformed header', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/stats',
      headers: { Authorization: 'NotBearer something' },
    })
    expect(res.statusCode).toBe(401)
  })

  it('allows /api/* with correct token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/stats',
      headers: authHeader(),
    })
    // 200 or 500 (DB not reachable in unit test) — not 401
    expect(res.statusCode).not.toBe(401)
  })

  it('rejects /ws with no token query param', async () => {
    const res = await app.inject({ method: 'GET', url: '/ws' })
    expect(res.statusCode).toBe(401)
  })

  it('rejects /ws with wrong token query param', async () => {
    const res = await app.inject({ method: 'GET', url: '/ws?token=badtoken' })
    expect(res.statusCode).toBe(401)
  })

  it('allows /ws with correct token query param', async () => {
    const res = await app.inject({ method: 'GET', url: `/ws?token=${SECRET}` })
    // Will not fully upgrade in inject() but must NOT return 401
    expect(res.statusCode).not.toBe(401)
  })
})
