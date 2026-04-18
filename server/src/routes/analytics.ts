import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../utils/prisma'

const querySchema = z.object({
  days: z.coerce.number().int().min(7).max(90).default(30),
})

interface DailyRow { date: Date; success: bigint; failed: bigint }
interface HourlyRow { hour: bigint; count: bigint }

export async function analyticsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { days?: string } }>('/api/analytics', async (req, reply) => {
    const { days } = querySchema.parse(req.query)

    const since = new Date()
    since.setDate(since.getDate() - days)
    since.setHours(0, 0, 0, 0)

    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    sevenDaysAgo.setHours(0, 0, 0, 0)

    const [dailyRows, hourlyRows, links] = await Promise.all([
      // Daily success/failed — last N days
      prisma.$queryRaw<DailyRow[]>`
        SELECT
          DATE(timestamp AT TIME ZONE 'Europe/Rome') AS date,
          COUNT(*) FILTER (WHERE success = true)  AS success,
          COUNT(*) FILTER (WHERE success = false) AS failed
        FROM click_logs
        WHERE timestamp >= ${since}
        GROUP BY DATE(timestamp AT TIME ZONE 'Europe/Rome')
        ORDER BY date ASC
      `,

      // Hourly distribution — last 7 days, successful clicks only
      prisma.$queryRaw<HourlyRow[]>`
        SELECT
          EXTRACT(HOUR FROM timestamp AT TIME ZONE 'Europe/Rome')::int AS hour,
          COUNT(*) AS count
        FROM click_logs
        WHERE timestamp >= ${sevenDaysAgo} AND success = true
        GROUP BY EXTRACT(HOUR FROM timestamp AT TIME ZONE 'Europe/Rome')::int
        ORDER BY hour ASC
      `,

      // Link progress
      prisma.link.findMany({
        select: {
          id: true,
          url: true,
          totalTarget: true,
          _count: { select: { logs: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ])

    // Fill missing days with zeros
    const dailyMap = new Map<string, { success: number; failed: number }>()
    for (const row of dailyRows) {
      const key = new Date(row.date).toISOString().slice(0, 10)
      dailyMap.set(key, { success: Number(row.success), failed: Number(row.failed) })
    }
    const daily: { date: string; success: number; failed: number }[] = []
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      daily.push({ date: key, ...(dailyMap.get(key) ?? { success: 0, failed: 0 }) })
    }

    // Fill missing hours with zeros
    const hourlyMap = new Map<number, number>()
    for (const row of hourlyRows) {
      hourlyMap.set(Number(row.hour), Number(row.count))
    }
    const hourly = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      count: hourlyMap.get(h) ?? 0,
    }))

    const linkProgress = links.map((l) => ({
      id: l.id,
      url: l.url,
      totalTarget: l.totalTarget,
      totalSent: l._count.logs,
    }))

    return reply.send({ data: { daily, hourly, links: linkProgress } })
  })
}
