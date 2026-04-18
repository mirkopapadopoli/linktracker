import { env } from '../config/env'

export interface DripSlot {
  delayMs: number
  scheduledAt: Date
}

/**
 * Weight per hour — models realistic Italian web traffic:
 * low morning, lunch peak, afternoon mid, strong evening peak, taper at night.
 */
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

/**
 * Build a CDF over 15-minute buckets within [effectiveStart, end].
 * Each bucket inherits the hourly weight of its starting hour.
 */
function buildCdf(effectiveStart: Date, end: Date): { startMs: number; endMs: number; cdf: number }[] {
  const BUCKET_MS = 15 * 60 * 1000
  const buckets: { startMs: number; endMs: number; weight: number }[] = []

  let cursor = effectiveStart.getTime()
  while (cursor < end.getTime()) {
    const bucketEnd = Math.min(cursor + BUCKET_MS, end.getTime())
    const hour = new Date(cursor).getHours()
    const w = HOUR_WEIGHTS[hour] ?? 0
    buckets.push({ startMs: cursor, endMs: bucketEnd, weight: w * (bucketEnd - cursor) })
    cursor = bucketEnd
  }

  const total = buckets.reduce((s, b) => s + b.weight, 0)
  if (total === 0) {
    // Fallback: uniform distribution if all weights are zero
    return buckets.map((b, i) => ({ startMs: b.startMs, endMs: b.endMs, cdf: (i + 1) / buckets.length }))
  }

  let cumulative = 0
  return buckets.map((b) => {
    cumulative += b.weight / total
    return { startMs: b.startMs, endMs: b.endMs, cdf: cumulative }
  })
}

/**
 * Sample a timestamp using Inverse CDF on the weighted bucket array.
 */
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

/**
 * Distribute N clicks across the active hours window using a realistic
 * hourly weight curve instead of uniform random.
 */
export function calculateDripSlots(totalClicks: number): DripSlot[] {
  const now = new Date()
  const start = new Date(now)
  start.setHours(env.ACTIVE_HOURS_START, 0, 0, 0)
  const end = new Date(now)
  end.setHours(env.ACTIVE_HOURS_END, 0, 0, 0)

  // If we're already past active hours, schedule for next day
  if (now >= end) {
    start.setDate(start.getDate() + 1)
    end.setDate(end.getDate() + 1)
  }

  // Effective start is max(now, start of active window)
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

/**
 * Calculate how many clicks remain for today for a given link.
 * sentToday is queried from the DB at call time.
 */
export function remainingClicksForToday(targetDaily: number, sentToday: number): number {
  return Math.max(0, targetDaily - sentToday)
}

/**
 * Deterministic daily jitter: same result for same (linkId, date) pair.
 * Uses the last 4 hex chars of linkId + day-of-year as a cheap pseudo-random seed.
 * Applies ±18% variation so the daily count feels organic, not mechanical.
 */
export function applyDailyJitter(targetDaily: number, linkId: string): number {
  if (targetDaily <= 1) return targetDaily

  const now = new Date()
  const dayOfYear = Math.floor(
    (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86_400_000
  )
  const seed = parseInt(linkId.slice(-4), 16)
  // Deterministic value in [0, 1) for this link+day
  const pseudoRandom = ((seed * 1013904223 + dayOfYear * 1664525) & 0x7fffffff) / 0x7fffffff
  // Map [0,1) → [0.82, 1.18]
  const multiplier = 0.82 + pseudoRandom * 0.36

  return Math.max(1, Math.round(targetDaily * multiplier))
}
