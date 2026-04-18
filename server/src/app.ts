import Fastify, { type FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import websocket from '@fastify/websocket'
import { ZodError } from 'zod'
import { env } from './config/env'
import { linksRoutes } from './routes/links'
import { statsRoutes } from './routes/stats'
import { queueRoutes } from './routes/queue'
import { errorLogsRoutes } from './routes/error-logs'
import { analyticsRoutes } from './routes/analytics'
import authPlugin from './plugins/auth'

export interface BuildAppOptions {
  /** Suppress all request logging (tests) */
  silent?: boolean
}

/**
 * Creates and configures the Fastify app with all plugins and routes.
 * Does NOT start listening — call app.listen() separately (done in index.ts).
 * Does NOT start the BullMQ worker or cron — those are side effects for index.ts.
 */
export async function buildApp(opts: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.silent ? false : {
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
    trustProxy: true,
  })

  await app.register(helmet, { contentSecurityPolicy: false })
  await app.register(cors, { origin: env.ALLOWED_ORIGIN, credentials: true })
  await app.register(rateLimit, { max: 100, timeWindow: '1 minute' })
  await app.register(authPlugin)
  await app.register(websocket)

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: 'Validation error', details: err.flatten().fieldErrors })
    }
    app.log.error(err)
    reply.status((err as { statusCode?: number }).statusCode ?? 500).send({ error: err.message })
  })

  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }))

  await app.register(linksRoutes)
  await app.register(statsRoutes)
  await app.register(queueRoutes)
  await app.register(errorLogsRoutes)
  await app.register(analyticsRoutes)

  return app
}
