import IORedis from 'ioredis'
import { env } from '../config/env'

export function createRedisConnection() {
  const connection = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  })

  connection.on('error', (err) => {
    console.error('[Redis] Connection error:', err.message)
  })

  return connection
}

export const redis = createRedisConnection()
