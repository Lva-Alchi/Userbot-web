import Redis from 'ioredis'
import { loadEnv } from './config/env'

export function createRedis(): Redis {
  const env = loadEnv()
  return new Redis(env.REDIS_URL, { maxRetriesPerRequest: null })
}
