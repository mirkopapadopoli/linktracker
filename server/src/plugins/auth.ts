import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import fp from 'fastify-plugin'
import { timingSafeEqual } from 'crypto'
import { env } from '../config/env'

function safeCompare(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a)
    const bufB = Buffer.from(b)
    if (bufA.length !== bufB.length) {
      timingSafeEqual(Buffer.alloc(bufA.length), Buffer.alloc(bufA.length))
      return false
    }
    return timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

async function authPlugin(app: FastifyInstance) {
  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.url === '/health') return
    if (!req.url.startsWith('/api') && !req.url.startsWith('/ws')) return

    // WebSocket upgrades: browsers cannot send custom headers, so the token
    // is passed as ?token=<secret> in the URL query string instead.
    const isWs = req.url.startsWith('/ws')
    const token = isWs
      ? ((req.query as Record<string, string>).token ?? '')
      : (req.headers.authorization ?? '').replace(/^Bearer\s+/, '')

    if (!safeCompare(token, env.DASHBOARD_SECRET)) {
      return reply.status(401).send({ error: 'Unauthorized' })
    }
  })
}

export default fp(authPlugin)
