import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../utils/prisma'

const querySchema = z.object({
  days:       z.coerce.number().int().min(1).max(90).default(30),
  hourlyDays: z.coerce.number().int().min(1).max(30).default(7),
  linkId:     z.string().optional(),
})

interface DailyRow  { date: Date;   success: bigint; failed: bigint }
interface HourlyRow { hour: bigint; count: bigint }

export async function analyticsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { days?: string; hourlyDays?: string; linkId?: string } }>(
    '/api/analytics',
    async (req, reply) => {
      const { days, hourlyDays, linkId } = querySchema.parse(req.query)

      const since = new Date()
      since.setDate(since.getDate() - days)
      since.setHours(0, 0, 0, 0)

      const hourlySince = new Date()
      hourlySince.setDate(hourlySince.getDate() - hourlyDays)
      hourlySince.setHours(0, 0, 0, 0)

      // Optional link filter for raw queries
      const linkFilter = linkId
        ? Prisma.sql`AND link_id = ${linkId}`
        : Prisma.sql``

      const [dailyRows, hourlyRows, links] = await Promise.all([
        prisma.$queryRaw<DailyRow[]>`
          SELECT
            DATE(timestamp AT TIME ZONE 'Europe/Rome') AS date,
            COUNT(*) FILTER (WHERE success = true)  AS success,
            COUNT(*) FILTER (WHERE success = false) AS failed
          FROM click_logs
          WHERE timestamp >= ${since} ${linkFilter}
          GROUP BY DATE(timestamp AT TIME ZONE 'Europe/Rome')
          ORDER BY date ASC
        `,

        prisma.$queryRaw<HourlyRow[]>`
          SELECT
            EXTRACT(HOUR FROM timestamp AT TIME ZONE 'Europe/Rome')::int AS hour,
            COUNT(*) AS count
          FROM click_logs
          WHERE timestamp >= ${hourlySince} AND success = true ${linkFilter}
          GROUP BY EXTRACT(HOUR FROM timestamp AT TIME ZONE 'Europe/Rome')::int
          ORDER BY hour ASC
        `,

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

      // Fill all 24 hours
      const hourlyMap = new Map<number, number>()
      for (const row of hourlyRows) {
        hourlyMap.set(Number(row.hour), Number(row.count))
      }
      const hourly = Array.from({ length: 24 }, (_, h) => ({
        hour: h,
        label: `${String(h).padStart(2, '0')}:00`,
        count: hourlyMap.get(h) ?? 0,
      }))

      const linkProgress = links.map((l) => ({
        id: l.id,
        url: l.url,
        totalTarget: l.totalTarget,
        totalSent: l._count.logs,
      }))

      return reply.send({ data: { daily, hourly, links: linkProgress } })
    }
  )
}
