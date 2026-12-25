import { Injectable } from '@nestjs/common'
import { REDIS_KEYS } from '@bot/shared'
import { RedisService } from '../redis/redis.module'

@Injectable()
export class UsageService {
  constructor(private readonly redis: RedisService) {}

  async increment(botId: string, by = 1): Promise<number> {
    const date = new Date().toISOString().slice(0, 10)
    const key = REDIS_KEYS.usage(botId, date)
    const total = await this.redis.getClient().incrby(key, by)
    await this.redis.getClient().expire(key, 60 * 60 * 48)
    return total
  }

  async today(botId: string): Promise<number> {
    const date = new Date().toISOString().slice(0, 10)
    const value = await this.redis.getClient().get(REDIS_KEYS.usage(botId, date))
    return value ? Number(value) : 0
  }
}
