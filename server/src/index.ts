import 'dotenv/config'

// playwright-extra stealth plugin fires CDP commands after browser close — ignore to prevent crash
process.on('uncaughtException', (err) => {
  if (err.message?.includes('cdpSession') || err.message?.includes('Target page, context or browser has been closed')) {
    return // swallow — harmless stealth plugin race condition
  }
  console.error('[uncaughtException]', err)
  process.exit(1)
})

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason)
  if (msg.includes('cdpSession') || msg.includes('Target page, context or browser has been closed')) {
    return // swallow — harmless stealth plugin race condition
  }
  console.error('[unhandledRejection]', reason)
})

import cron from 'node-cron'
import { env } from './config/env'
import { prisma } from './utils/prisma'
import { redis } from './utils/redis'
import { startClickWorker } from './queue/click.worker'
import { scheduleDripForAllLinks, scheduleMidnightDripForAllLinks } from './queue/click.producer'
import { buildApp } from './app'

type WsSocket = import('@fastify/websocket').WebSocket
const wsClients = new Set<WsSocket>()

export function broadcastClickEvent(event: object) {
  const msg = JSON.stringify(event)
  for (const client of wsClients) {
    if (client.readyState === 1) client.send(msg)
  }
}

async function main() {
  const app = await buildApp()

  // WebSocket — broadcast click events to connected dashboard clients
  app.get('/ws', { websocket: true }, (socket) => {
    wsClients.add(socket)
    socket.on('close', () => wsClients.delete(socket))
  })

  // Start BullMQ worker
  const worker = startClickWorker(broadcastClickEvent, app.log)
  app.log.info('BullMQ click worker started')

  // Schedule drip on startup so jobs are enqueued even after a server restart
  scheduleDripForAllLinks().catch((err) =>
    app.log.error('[Startup] scheduleDripForAllLinks failed:', err)
  )

  // Midnight cron: reschedule drip for all active links (respects totalTarget)
  cron.schedule('0 0 * * *', async () => {
    app.log.info('[Cron] Midnight Rome — cancelling stale jobs, rescheduling with carryover')
    await scheduleMidnightDripForAllLinks()
  }, { timezone: 'Europe/Rome' })

  // Graceful shutdown
  const shutdown = async () => {
    app.log.info('Shutting down...')
    await worker.pause()
    await worker.close()
    await app.close()
    await prisma.$disconnect()
    redis.disconnect()
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  await app.listen({ port: env.PORT, host: '0.0.0.0' })
  app.log.info(`LinkTracker server running on http://localhost:${env.PORT}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
