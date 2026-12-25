import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Redis from 'ioredis'
import { UsageService } from './usage.service'

const REDIS_URL = process.env['REDIS_URL'] ?? 'redis://localhost:6379'

describe('UsageService (redis counters)', () => {
  let redis: Redis
  let service: UsageService
  const botId = `test-bot-${Date.now()}`

  beforeEach(() => {
    redis = new Redis(REDIS_URL, { maxRetriesPerRequest: null })
    service = new UsageService({ getClient: () => redis } as never)
  })

  afterEach(async () => {
    const keys = await redis.keys(`usage:${botId}:*`)
    if (keys.length) await redis.del(...keys)
    await redis.quit()
  })

  it('increments atomically', async () => {
    expect(await service.increment(botId)).toBe(1)
    expect(await service.increment(botId, 4)).toBe(5)
    expect(await service.today(botId)).toBe(5)
  })

  it('handles concurrent increments without losing updates', async () => {
    const parallel = 200
    await Promise.all(Array.from({ length: parallel }, () => service.increment(botId)))
    expect(await service.today(botId)).toBe(parallel)
  })
})
