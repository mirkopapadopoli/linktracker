import { Worker, type Job } from 'bullmq'
import type { FastifyBaseLogger } from 'fastify'
import { env } from '../config/env'
import { prisma } from '../utils/prisma'
import { executeClick } from '../automation/click-executor'
import { CLICK_QUEUE_NAME, type ClickJobData, cancelJobsForLink } from './click.producer'
import { logFailedClick } from '../utils/error-file-logger'
import { createCompletionEventOnce } from '../utils/link-events'

let _worker: Worker | null = null

let broadcastFn: ((event: object) => void) | null = null

export function startClickWorker(
  broadcast: (event: object) => void,
  logger: FastifyBaseLogger
): Worker {
  broadcastFn = broadcast

  _worker = new Worker<ClickJobData>(
    CLICK_QUEUE_NAME,
    async (job: Job<ClickJobData>) => {
      const { linkId, url } = job.data

      // Verify link is still active
      const link = await prisma.link.findUnique({ where: { id: linkId } })
      if (!link || !link.active) {
        return { skipped: true, reason: 'Link inactive' }
      }

      if (link.totalTarget > 0) {
        const totalSentCheck = await prisma.clickLog.count({ where: { linkId, success: true } })
        if (totalSentCheck >= link.totalTarget) {
          return { skipped: true, reason: 'Total target reached' }
        }
      }

      const result = await executeClick({ url, linkId })

      // Surface proxy rotation failures as exceptions so BullMQ retries the job
      if (!result.success && result.errorMessage?.startsWith('Proxy rotation')) {
        throw new Error(result.errorMessage)
      }

      // Persist ClickLog
      const log = await prisma.clickLog.create({
        data: {
          linkId,
          ipUsed: result.ip,
          userAgentUsed: result.userAgent,
          referrer: result.referrer,
          success: result.success,
          errorMessage: result.errorMessage,
          durationMs: result.durationMs,
        },
      })

      // Check completion after successful click
      if (result.success && link.totalTarget > 0) {
        const totalSent = await prisma.clickLog.count({
          where: { linkId, success: true },
        })
        if (totalSent >= link.totalTarget) {
          createCompletionEventOnce(linkId, totalSent).catch(() => {})
          await prisma.link.update({ where: { id: linkId }, data: { active: false } })
          cancelJobsForLink(linkId).catch((err) => logger.error({ err }, '[Worker] cancelJobsForLink failed'))
        }
      }

      // Write failed click to error log file
      if (!result.success) {
        try {
          logFailedClick({
            linkId,
            url,
            ip: result.ip ?? null,
            userAgent: result.userAgent,
            errorMessage: result.errorMessage ?? null,
            durationMs: result.durationMs,
            timestamp: log.timestamp.toISOString(),
          })
        } catch { /* file logging is best-effort */ }
      }

      // Broadcast real-time event to WebSocket clients
      broadcast({
        type: 'click',
        linkId,
        logId: log.id,
        success: result.success,
        ip: result.ip,
        userAgent: result.userAgent.substring(0, 80),
        referrer: result.referrer,
        durationMs: result.durationMs,
        timestamp: log.timestamp.toISOString(),
        error: result.errorMessage,
      })

      return result
    },
    {
      connection: (() => {
        const url = new URL(env.REDIS_URL)
        return {
          host: url.hostname,
          port: Number(url.port) || 6379,
          ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
        }
      })(),
      concurrency: env.MAX_CONCURRENT_BROWSERS,
    }
  )

  _worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, '[Worker] Job failed')
  })

  _worker.on('error', (err) => {
    logger.error({ err: err.message }, '[Worker] Worker error')
  })

  return _worker
}

export function getWorker(): Worker | null {
  return _worker
}
