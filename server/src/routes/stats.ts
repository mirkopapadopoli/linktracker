import { FastifyInstance } from 'fastify'
import { prisma } from '../utils/prisma'

export async function statsRoutes(app: FastifyInstance) {
  // GET /api/stats
  app.get('/api/stats', async (_req, reply) => {
    const today = new Date(new Date().setHours(0, 0, 0, 0))

    const [totalClicks, clicksToday, activeLinks, recentLogs] = await Promise.all([
      prisma.clickLog.count({ where: { success: true } }),
      prisma.clickLog.count({ where: { success: true, timestamp: { gte: today } } }),
      prisma.link.count({ where: { active: true } }),
      prisma.clickLog.findMany({
        orderBy: { timestamp: 'desc' },
        take: 50,
        include: {
          link: { select: { url: true } },
        },
      }),
    ])

    return reply.send({
      data: {
        totalClicks,
        clicksToday,
        activeLinks,
        recentLogs,
      },
    })
  })
}
