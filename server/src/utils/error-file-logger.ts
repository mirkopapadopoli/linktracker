import pino from 'pino'
import path from 'path'
import fs from 'fs'

const LOGS_DIR = path.join(__dirname, '../../logs')

export interface FailedClickLog {
  linkId: string
  url: string
  ip: string | null
  userAgent: string | null
  errorMessage: string | null
  durationMs: number | null
  timestamp: string
}

let currentDate = ''
let logger: pino.Logger | null = null

function getLogger(): pino.Logger {
  const today = new Date().toISOString().slice(0, 10) // YYYY-MM-DD
  if (today !== currentDate || !logger) {
    currentDate = today
    if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true })
    const dest = pino.destination(path.join(LOGS_DIR, `errors-${today}.log`))
    logger = pino({ level: 'error' }, dest)
  }
  return logger
}

export function logFailedClick(data: FailedClickLog): void {
  getLogger().error(data, 'click_failed')
}
