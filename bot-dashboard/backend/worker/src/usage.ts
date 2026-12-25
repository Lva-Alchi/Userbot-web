import type Redis from 'ioredis'
import { REDIS_KEYS } from '@bot/shared'

export class UsageCounter {
  constructor(private readonly redis: Redis) {}

  async increment(botId: string, by = 1): Promise<number> {
    const date = new Date().toISOString().slice(0, 10)
    const key = REDIS_KEYS.usage(botId, date)
    const total = await this.redis.incrby(key, by)
    await this.redis.expire(key, 60 * 60 * 48)
    return total
  }
}
