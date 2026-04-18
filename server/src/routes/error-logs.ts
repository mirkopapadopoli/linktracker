import { FastifyInstance } from 'fastify'
import { Prisma } from '@prisma/client'
import { prisma } from '../utils/prisma'

export async function errorLogsRoutes(app: FastifyInstance) {
  app.get<{
    Querystring: {
      linkId?: string
      date?: string
      search?: string
      limit?: string
      offset?: string
    }
  }>('/api/error-logs', async (req, reply) => {
    const limit = Math.min(Number(req.query.limit ?? 50), 200)
    const offset = Number(req.query.offset ?? 0)

    const where: Prisma.ClickLogWhereInput = {
      success: false,
    }

    if (req.query.linkId) {
      where.linkId = req.query.linkId
    }

    if (req.query.date) {
      const day = new Date(req.query.date)
      const nextDay = new Date(day)
      nextDay.setDate(nextDay.getDate() + 1)
      where.timestamp = { gte: day, lt: nextDay }
    }

    if (req.query.search) {
      where.errorMessage = { contains: req.query.search, mode: 'insensitive' }
    }

    const [logs, total] = await Promise.all([
      prisma.clickLog.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
        include: { link: { select: { url: true } } },
      }),
      prisma.clickLog.count({ where }),
    ])

    return reply.send({ data: logs, total, limit, offset })
  })
}
