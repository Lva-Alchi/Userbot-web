import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { RedisService } from '../redis/redis.module'
import { getEnv } from '../config/env'

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly redis: RedisService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>()
    const env = getEnv()
    const scope = ctx.getClass().name
    const ip = req.ip ?? 'unknown'
    const key = `ratelimit:${scope}:${ip}`
    const count = await this.redis.getClient().incr(key)
    if (count === 1) await this.redis.getClient().pexpire(key, env.RATE_LIMIT_WINDOW_MS)
    if (count > env.RATE_LIMIT_MAX) {
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS)
    }
    return true
  }
}
