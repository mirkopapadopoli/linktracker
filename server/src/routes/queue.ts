import { FastifyInstance } from 'fastify'
import {
  getClickQueue,
  scheduleDripForLink,
  scheduleDripForAllLinks,
  cancelJobsForLink,
  drainQueue,
} from '../queue/click.producer'
import { createLinkEvent } from '../utils/link-events'

export async function queueRoutes(app: FastifyInstance) {
  // GET /api/queue/status
  app.get('/api/queue/status', async (_req, reply) => {
    const queue = getClickQueue()
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ])
    return reply.send({ data: { waiting, active, completed, failed, delayed } })
  })

  // POST /api/queue/pause
  app.post('/api/queue/pause', async (_req, reply) => {
    await getClickQueue().pause()
    return reply.send({ data: { paused: true } })
  })

  // POST /api/queue/resume
  app.post('/api/queue/resume', async (_req, reply) => {
    await getClickQueue().resume()
    return reply.send({ data: { paused: false } })
  })

  // POST /api/queue/clean
  app.post('/api/queue/clean', async (_req, reply) => {
    const queue = getClickQueue()
    await queue.clean(0, 10000, 'completed')
    await queue.clean(0, 10000, 'failed')
    return reply.send({ data: { cleaned: true } })
  })

  // POST /api/links/:id/schedule — manually trigger drip for a link
  app.post<{ Params: { id: string } }>('/api/links/:id/schedule', async (req, reply) => {
    const scheduled = await scheduleDripForLink(req.params.id)
    if (scheduled > 0) {
      await createLinkEvent(req.params.id, 'started', `${scheduled} click schedulati`)
    }
    return reply.send({ data: { scheduled } })
  })

  // POST /api/links/:id/stop — cancel all queued jobs for a link
  app.post<{ Params: { id: string } }>('/api/links/:id/stop', async (req, reply) => {
    const cancelled = await cancelJobsForLink(req.params.id)
    await createLinkEvent(req.params.id, 'paused', `${cancelled} job rimossi dalla coda`)
    return reply.send({ data: { cancelled } })
  })

  // POST /api/queue/schedule-all — trigger drip for all active links
  app.post('/api/queue/schedule-all', async (_req, reply) => {
    await scheduleDripForAllLinks()
    return reply.send({ data: { ok: true } })
  })

  // POST /api/queue/drain — remove ALL delayed/waiting jobs
  app.post('/api/queue/drain', async (_req, reply) => {
    const removed = await drainQueue()
    return reply.send({ data: { removed } })
  })
}
