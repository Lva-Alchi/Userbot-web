import { Global, Injectable, Module, OnModuleDestroy } from '@nestjs/common'
import Redis from 'ioredis'
import { getEnv } from '../config/env'

export type RedisClient = Redis

@Injectable()
export class RedisService implements OnModuleDestroy {
  private client?: Redis
  private publisher?: Redis
  private subscriber?: Redis

  private create(): Redis {
    const client = new Redis(getEnv().REDIS_URL, { maxRetriesPerRequest: null })
    client.on('error', (err) => {
      console.error(JSON.stringify({ level: 'error', scope: 'redis', msg: err.message }))
    })
    return client
  }

  getClient(): Redis {
    if (!this.client) this.client = this.create()
    return this.client
  }

  getPublisher(): Redis {
    if (!this.publisher) this.publisher = this.create()
    return this.publisher
  }

  getSubscriber(): Redis {
    if (!this.subscriber) this.subscriber = this.create()
    return this.subscriber
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    await this.getPublisher().publish(channel, JSON.stringify(payload))
  }

  async ping(): Promise<boolean> {
    const res = await this.getClient().ping()
    return res === 'PONG'
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.client?.quit(), this.publisher?.quit(), this.subscriber?.quit()])
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
