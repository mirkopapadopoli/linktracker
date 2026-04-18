import { buildApp } from '../app'
import type { FastifyInstance } from 'fastify'

const SECRET = 'a'.repeat(32) // 32-char test secret

/** Builds a silent Fastify app ready for inject() calls */
export async function createTestApp(): Promise<FastifyInstance> {
  // Set env vars required by env.ts before importing app
  process.env.DASHBOARD_SECRET = SECRET
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
  process.env.REDIS_URL = 'redis://localhost:6379'
  process.env.AIRPROXY_ROTATE_URL = 'http://localhost:9999/rotate'

  const app = await buildApp({ silent: true })
  await app.ready()
  return app
}

/** Authorization header with the test secret */
export function authHeader() {
  return { Authorization: `Bearer ${SECRET}` }
}

export { SECRET }
