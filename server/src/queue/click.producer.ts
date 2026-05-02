import { Queue } from 'bullmq'
import { env } from '../config/env'
import { prisma } from '../utils/prisma'
import { calculateDripSlots, remainingClicksForToday, applyDailyJitter } from '../services/drip.service'
import { romeStartOfDay } from '../utils/date'

export const CLICK_QUEUE_NAME = 'click-execution'

// BullMQ bundles its own ioredis — pass connection object to avoid version conflicts.
// We must parse the URL manually because BullMQ does not accept a URL string directly.
function getRedisConnection() {
  const url = new URL(env.REDIS_URL)
  return {
    host: url.hostname,
    port: Number(url.port) || 6379,
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
  }
}

let _queue: Queue | null = null

export function getClickQueue(): Queue {
  if (!_queue) {
    _queue = new Queue(CLICK_QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    })
  }
  return _queue
}

export interface ClickJobData {
  linkId: string
  url: string
}

/**
 * Schedule all remaining clicks for today for a given link.
 * Uses drip-feed algorithm to distribute clicks across active hours.
 */
export async function scheduleDripForLink(linkId: string): Promise<number> {
  const link = await prisma.link.findUnique({ where: { id: linkId } })
  if (!link || !link.active) return 0

  const today = romeStartOfDay()
  const sentToday = await prisma.clickLog.count({
    where: { linkId, success: true, timestamp: { gte: today } },
  })

  const totalSent = await prisma.clickLog.count({
    where: { linkId, success: true },
  })

  // Stop scheduling if total target reached (0 = unlimited)
  if (link.totalTarget > 0 && totalSent >= link.totalTarget) return 0

  // Apply deterministic daily jitter only when starting from 0 (first schedule of the day)
  const effectiveDaily = sentToday === 0
    ? applyDailyJitter(link.targetDaily, link.id)
    : link.targetDaily
  let remaining = remainingClicksForToday(effectiveDaily, sentToday)

  // Cap to remaining total quota
  if (link.totalTarget > 0) {
    remaining = Math.min(remaining, link.totalTarget - totalSent)
  }

  // Subtract jobs already queued — prevents double-scheduling on restart or manual trigger
  const alreadyQueued = (await getQueuedCountsPerLink())[linkId] ?? 0
  remaining = Math.max(0, remaining - alreadyQueued)

  if (remaining <= 0) return 0

  const slots = calculateDripSlots(remaining)
  const queue = getClickQueue()

  const jobData: ClickJobData = { linkId, url: link.url }
  const jobs = slots.map((slot, i) => ({
    name: `click:${linkId}:${Date.now()}:${i}`,
    data: jobData,
    opts: { delay: slot.delayMs },
  }))

  await queue.addBulk(jobs)
  return jobs.length
}

/**
 * Schedule drip for all active links.
 */
export async function scheduleDripForAllLinks(): Promise<void> {
  const links = await prisma.link.findMany({ where: { active: true } })
  for (const link of links) {
    await scheduleDripForLink(link.id)
  }
}

/**
 * Midnight-only variant: cancels stale yesterday jobs, computes carryover,
 * schedules today's quota + missed clicks from yesterday.
 */
export async function scheduleMidnightDripForLink(linkId: string): Promise<number> {
  const link = await prisma.link.findUnique({ where: { id: linkId } })
  if (!link || !link.active) return 0

  // Cancel stale jobs from yesterday's window before rescheduling
  await cancelJobsForLink(linkId)

  const today     = romeStartOfDay()
  const yesterday = romeStartOfDay(new Date(today.getTime() - 86_400_000))

  const sentToday = await prisma.clickLog.count({
    where: { linkId, success: true, timestamp: { gte: today } },
  })
  const sentYesterday = await prisma.clickLog.count({
    where: { linkId, success: true, timestamp: { gte: yesterday, lt: today } },
  })
  const totalSent = await prisma.clickLog.count({
    where: { linkId, success: true },
  })

  if (link.totalTarget > 0 && totalSent >= link.totalTarget) return 0

  // Re-derive yesterday's jittered target deterministically
  const yesterdayJittered = applyDailyJitter(link.targetDaily, link.id, yesterday)
  const carryover = Math.max(0, yesterdayJittered - sentYesterday)

  // At midnight sentToday is always 0 — jitter is always applied fresh
  const effectiveDaily = applyDailyJitter(link.targetDaily, link.id)
  let remaining = remainingClicksForToday(effectiveDaily, sentToday) + carryover

  if (link.totalTarget > 0) {
    remaining = Math.min(remaining, link.totalTarget - totalSent)
  }

  if (remaining <= 0) return 0

  const slots = calculateDripSlots(remaining)
  const queue = getClickQueue()

  const jobData: ClickJobData = { linkId, url: link.url }
  const jobs = slots.map((slot, i) => ({
    name: `click:${linkId}:${Date.now()}:${i}`,
    data: jobData,
    opts: { delay: slot.delayMs },
  }))

  await queue.addBulk(jobs)
  return jobs.length
}

/**
 * Midnight variant for all active links.
 */
export async function scheduleMidnightDripForAllLinks(): Promise<void> {
  const links = await prisma.link.findMany({ where: { active: true } })
  for (const link of links) {
    await scheduleMidnightDripForLink(link.id)
  }
}

let _countsCache: { data: Record<string, number>; expiresAt: number } | null = null

/**
 * Returns a map of linkId → queued job count (delayed + waiting).
 * Result is cached for 5 seconds to avoid fetching all jobs on every dashboard request.
 */
export async function getQueuedCountsPerLink(): Promise<Record<string, number>> {
  const now = Date.now()
  if (_countsCache && now < _countsCache.expiresAt) {
    return _countsCache.data
  }

  const queue = getClickQueue()
  const jobs = await queue.getJobs(['delayed', 'waiting', 'active'])
  const counts: Record<string, number> = {}
  for (const job of jobs) {
    const { linkId } = job.data as ClickJobData
    counts[linkId] = (counts[linkId] ?? 0) + 1
  }

  _countsCache = { data: counts, expiresAt: now + 5000 }
  return counts
}


/**
 * Cancels all delayed/waiting jobs for a specific link.
 * Returns how many jobs were removed.
 */
export async function cancelJobsForLink(linkId: string): Promise<number> {
  const queue = getClickQueue()
  const jobs = await queue.getJobs(['delayed', 'waiting'])
  const linkJobs = jobs.filter((j) => (j.data as ClickJobData).linkId === linkId)
  await Promise.all(linkJobs.map((j) => j.remove()))
  return linkJobs.length
}

/**
 * Removes ALL delayed and waiting jobs from the queue.
 * Returns how many jobs were removed.
 */
export async function drainQueue(): Promise<number> {
  const queue = getClickQueue()
  const jobs = await queue.getJobs(['delayed', 'waiting'])
  await Promise.all(jobs.map((j) => j.remove()))
  return jobs.length
}
