import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { EVENTS } from '@bot/shared'
import { RedisService } from '../redis/redis.module'

export interface BotEvent {
  type: string
  botId?: string
  payload?: unknown
  ts: string
}

@Injectable()
export class EventsBridge implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsBridge.name)
  private readonly handlers = new Set<(event: BotEvent) => void>()
  private started = false

  constructor(private readonly redis: RedisService) {}

  onModuleInit(): void {
    void this.start()
  }

  async onModuleDestroy(): Promise<void> {
    this.started = false
    try {
      await this.redis.getSubscriber().unsubscribe()
    } catch {
      /* ignore */
    }
  }

  onEvent(handler: (event: BotEvent) => void): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  private async start(): Promise<void> {
    if (this.started) return
    this.started = true
    const subscriber = this.redis.getSubscriber()
    await subscriber.subscribe(
      EVENTS.CONFIG_UPDATED,
      EVENTS.STATUS_UPDATED,
      EVENTS.QR_RECEIVED,
      EVENTS.SESSION_STATE,
      EVENTS.USAGE_INCREMENTED
    )
    subscriber.on('message', (channel, message) => {
      let payload: unknown
      try {
        payload = JSON.parse(message)
      } catch {
        payload = message
      }
      const body = (payload ?? {}) as { botId?: string; [k: string]: unknown }
      const event: BotEvent = { type: channel, botId: body.botId, payload, ts: new Date().toISOString() }
      for (const handler of this.handlers) {
        try {
          handler(event)
        } catch (err) {
          this.logger.error(`event handler failed: ${(err as Error).message}`)
        }
      }
    })
    this.logger.log('Subscribed to Redis event channels')
  }
}
