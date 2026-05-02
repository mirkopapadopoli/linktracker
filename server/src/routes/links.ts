import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../utils/prisma'
import { getQueuedCountsPerLink, cancelJobsForLink } from '../queue/click.producer'
import { createLinkEvent, createCompletionEventOnce } from '../utils/link-events'
import { romeStartOfDay } from '../utils/date'

const createLinkBody = z.object({
  url: z.string().url(),
  name: z.string().max(200).optional(),
  targetDaily: z.number().int().min(1).max(100000).default(100),
  totalTarget: z.number().int().min(0).max(10000000).default(0),
})

const updateLinkBody = z.object({
  url: z.string().url().optional(),
  name: z.string().max(200).optional(),
  targetDaily: z.number().int().min(1).max(100000).optional(),
  totalTarget: z.number().int().min(0).max(10000000).optional(),
  active: z.boolean().optional(),
  blocked: z.boolean().optional(),
})

export async function linksRoutes(app: FastifyInstance) {
  // GET /api/links
  app.get('/api/links', async (_req, reply) => {
    const [links, queuedCounts] = await Promise.all([
      prisma.link.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { logs: true } },
          logs: {
            where: {
              timestamp: { gte: romeStartOfDay() },
              success: true,
            },
            select: { id: true },
          },
        },
      }),
      getQueuedCountsPerLink(),
    ])

    const data = links.map((link) => ({
      id: link.id,
      url: link.url,
      name: link.name,
      targetDaily: link.targetDaily,
      totalTarget: link.totalTarget,
      active: link.active,
      blocked: link.blocked,
      createdAt: link.createdAt,
      totalSent: link._count.logs,
      sentToday: link.logs.length,
      queuedJobs: queuedCounts[link.id] ?? 0,
    }))

    return reply.send({ data })
  })

  // GET /api/links/:id
  app.get<{ Params: { id: string } }>('/api/links/:id', async (req, reply) => {
    const link = await prisma.link.findUnique({
      where: { id: req.params.id },
    })
    if (!link) return reply.status(404).send({ error: 'Link not found' })

    const sentToday = await prisma.clickLog.count({
      where: {
        linkId: link.id,
        success: true,
        timestamp: { gte: romeStartOfDay() },
      },
    })
    const totalSent = await prisma.clickLog.count({
      where: { linkId: link.id, success: true },
    })

    return reply.send({ data: { ...link, sentToday, totalSent } })
  })

  // POST /api/links
  app.post('/api/links', async (req, reply) => {
    const body = createLinkBody.parse(req.body)
    const link = await prisma.link.create({ data: body })
    return reply.status(201).send({ data: link })
  })

  // PUT /api/links/:id
  app.put<{ Params: { id: string } }>('/api/links/:id', async (req, reply) => {
    const body = updateLinkBody.parse(req.body)

    const previous = await prisma.link.findUnique({ where: { id: req.params.id } })
    if (!previous) return reply.status(404).send({ error: 'Link not found' })

    const link = await prisma.link.update({
      where: { id: req.params.id },
      data: body,
    })

    if (body.active !== undefined && body.active !== previous.active) {
      await createLinkEvent(link.id, body.active ? 'started' : 'paused')
    }
    if (body.blocked !== undefined && body.blocked !== previous.blocked) {
      await createLinkEvent(link.id, body.blocked ? 'blocked' : 'unblocked')
    }

    // If totalTarget was changed and the link is now complete, stop it
    if (link.totalTarget > 0) {
      const totalSent = await prisma.clickLog.count({ where: { linkId: link.id, success: true } })
      if (totalSent >= link.totalTarget && link.active) {
        await prisma.link.update({ where: { id: link.id }, data: { active: false } })
        await createCompletionEventOnce(link.id, totalSent)
        cancelJobsForLink(link.id).catch((err) => app.log.error({ err }, '[links] cancelJobsForLink failed on PUT'))
        return reply.send({ data: { ...link, active: false } })
      }
    }

    return reply.send({ data: link })
  })

  // DELETE /api/links/:id
  app.delete<{ Params: { id: string } }>('/api/links/:id', async (req, reply) => {
    await prisma.link.delete({ where: { id: req.params.id } })
    return reply.status(204).send()
  })

  // GET /api/links/:id/logs
  app.get<{ Params: { id: string }; Querystring: { limit?: string; offset?: string } }>(
    '/api/links/:id/logs',
    async (req, reply) => {
      const limit = Math.min(Number(req.query.limit ?? 50), 200)
      const offset = Number(req.query.offset ?? 0)

      const logs = await prisma.clickLog.findMany({
        where: { linkId: req.params.id },
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
      })

      return reply.send({ data: logs })
    }
  )

  // GET /api/links/:id/events
  app.get<{ Params: { id: string }; Querystring: { limit?: string; offset?: string } }>(
    '/api/links/:id/events',
    async (req, reply) => {
      const limit = Math.min(Number(req.query.limit ?? 30), 100)
      const offset = Number(req.query.offset ?? 0)

      const events = await prisma.linkEvent.findMany({
        where: { linkId: req.params.id },
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
      })

      return reply.send({ data: events })
    }
  )
}
