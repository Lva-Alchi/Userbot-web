import { randomUUID } from 'node:crypto'
import type Redis from 'ioredis'
import { REDIS_KEYS } from '@bot/shared'
import { loadEnv } from './config/env'

export interface LockHandle {
  botId: string
  token: string
  release: () => Promise<void>
}

export class LockManager {
  constructor(private readonly redis: Redis, private readonly workerId: string) {}

  async acquire(botId: string): Promise<LockHandle | null> {
    const env = loadEnv()
    const token = `${this.workerId}:${randomUUID()}`
    const key = REDIS_KEYS.botLock(botId)
    const ok = await this.redis.set(key, token, 'PX', env.WORKER_LOCK_TTL_MS, 'NX')
    if (ok !== 'OK') return null
    return {
      botId,
      token,
      release: async () => {
        await this.redis.eval(
          `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`,
          1,
          key,
          token
        )
      },
    }
  }

  async renew(handle: LockHandle): Promise<boolean> {
    const env = loadEnv()
    const key = REDIS_KEYS.botLock(handle.botId)
    const res = await this.redis.eval(
      `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end`,
      1,
      key,
      handle.token,
      String(env.WORKER_LOCK_TTL_MS)
    )
    return res === 1
  }

  async isHeldByOther(botId: string): Promise<boolean> {
    const value = await this.redis.get(REDIS_KEYS.botLock(botId))
    if (!value) return false
    return !value.startsWith(`${this.workerId}:`)
  }
}
