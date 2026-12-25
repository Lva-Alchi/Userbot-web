import type Redis from 'ioredis'
import { REDIS_KEYS } from '@bot/shared'

export class DedupeStore {
  constructor(private readonly redis: Redis) {}

  async seen(messageId: string, ttlSeconds = 300): Promise<boolean> {
    const key = REDIS_KEYS.dedupe(messageId)
    const res = await this.redis.set(key, '1', 'EX', ttlSeconds, 'NX')
    return res !== 'OK'
  }
}
