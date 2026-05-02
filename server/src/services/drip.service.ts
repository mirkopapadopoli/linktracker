import { env } from '../config/env'
import { romeStartOfDay, getRomeHour } from '../utils/date'

export interface DripSlot {
  delayMs: number
  scheduledAt: Date
}

const HOUR_WEIGHTS: Record<number, number> = {
  0: 0.06, 1: 0.05, 2: 0.04, 3: 0.04, 4: 0.05, 5: 0.08, 6: 0.10, 7: 0.20,
  8:  0.4,
  9:  0.5,
  10: 0.7,
  11: 0.9,
  12: 1.4,
  13: 1.3,
  14: 0.9,
  15: 0.9,
  16: 1.0,
  17: 1.1,
  18: 1.5,
  19: 1.8,
  20: 1.6,
  21: 1.2,
  22: 0.7,
  23: 0.15,
}

function buildCdf(effectiveStart: Date, end: Date): { startMs: number; endMs: number; cdf: number }[] {
  const BUCKET_MS = 15 * 60 * 1000
  const buckets: { startMs: number; endMs: number; weight: number }[] = []

  let cursor = effectiveStart.getTime()
  while (cursor < end.getTime()) {
    const bucketEnd = Math.min(cursor + BUCKET_MS, end.getTime())
    // Use Rome hour for HOUR_WEIGHTS lookup (traffic patterns are in Italian local time)
    const hour = getRomeHour(new Date(cursor))
    const w = HOUR_WEIGHTS[hour] ?? 0
    buckets.push({ startMs: cursor, endMs: bucketEnd, weight: w * (bucketEnd - cursor) })
    cursor = bucketEnd
  }

  const total = buckets.reduce((s, b) => s + b.weight, 0)
  if (total === 0) {
    return buckets.map((b, i) => ({ startMs: b.startMs, endMs: b.endMs, cdf: (i + 1) / buckets.length }))
  }

  let cumulative = 0
  return buckets.map((b) => {
    cumulative += b.weight / total
    return { startMs: b.startMs, endMs: b.endMs, cdf: cumulative }
  })
}

function sampleWeightedTimestamp(cdf: { startMs: number; endMs: number; cdf: number }[]): number {
  const u = Math.random()
  for (const bucket of cdf) {
    if (u <= bucket.cdf) {
      return bucket.startMs + Math.random() * (bucket.endMs - bucket.startMs)
    }
  }
  const last = cdf[cdf.length - 1]
  return last.startMs + Math.random() * (last.endMs - last.startMs)
}

export function calculateDripSlots(totalClicks: number): DripSlot[] {
  const now = new Date()
  // Build active window in Rome timezone:
  // start = Rome midnight + ACTIVE_HOURS_START hours
  // end   = Rome midnight + ACTIVE_HOURS_END hours
  const romeToday = romeStartOfDay(now)
  const start = new Date(romeToday.getTime() + env.ACTIVE_HOURS_START * 3_600_000)
  const end   = new Date(romeToday.getTime() + env.ACTIVE_HOURS_END   * 3_600_000)

  // If we're already past today's active window, schedule for next day
  if (now >= end) {
    const tomorrow = new Date(now.getTime() + 86_400_000)
    const romeTomorrow = romeStartOfDay(tomorrow)
    start.setTime(romeTomorrow.getTime() + env.ACTIVE_HOURS_START * 3_600_000)
    end.setTime(romeTomorrow.getTime()   + env.ACTIVE_HOURS_END   * 3_600_000)
  }

  const effectiveStart = now > start ? now : start
  const windowMs = end.getTime() - effectiveStart.getTime()

  if (windowMs <= 0 || totalClicks <= 0) return []

  const cdf = buildCdf(effectiveStart, end)

  const timestamps: number[] = []
  for (let i = 0; i < totalClicks; i++) {
    timestamps.push(sampleWeightedTimestamp(cdf))
  }
  timestamps.sort((a, b) => a - b)

  return timestamps.map((ts) => ({
    delayMs: Math.max(0, ts - now.getTime()),
    scheduledAt: new Date(ts),
  }))
}

export function remainingClicksForToday(targetDaily: number, sentToday: number): number {
  return Math.max(0, targetDaily - sentToday)
}

/**
 * Deterministic daily jitter: same result for same (linkId, date) pair.
 * Accepts an optional `forDate` so the midnight scheduler can compute yesterday's jitter.
 */
export function applyDailyJitter(targetDaily: number, linkId: string, forDate?: Date): number {
  if (targetDaily <= 1) return targetDaily

  const ref = forDate ?? new Date()
  const romeToday = romeStartOfDay(ref)
  const romeYear = Number(ref.toLocaleDateString('sv', { timeZone: 'Europe/Rome' }).split('-')[0])
  const romeYearStart = romeStartOfDay(new Date(Date.UTC(romeYear, 0, 1)))
  const dayOfYear = Math.floor((romeToday.getTime() - romeYearStart.getTime()) / 86_400_000)

  const seed = parseInt(linkId.slice(-4), 16)
  const pseudoRandom = ((seed * 1013904223 + dayOfYear * 1664525) & 0x7fffffff) / 0x7fffffff
  const multiplier = 0.82 + pseudoRandom * 0.36

  return Math.max(1, Math.round(targetDaily * multiplier))
}
