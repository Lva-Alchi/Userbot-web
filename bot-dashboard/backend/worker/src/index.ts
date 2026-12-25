import { PrismaClient } from '@bot/db'
import { EVENTS, decrypt, type BotStatus } from '@bot/shared'
import type Redis from 'ioredis'
import pino from 'pino'
import { loadEnv } from './config/env'
import { createRedis } from './redis'
import { LockManager, type LockHandle } from './lock'
import { DedupeStore } from './dedupe'
import { UsageCounter } from './usage'
import { DbSessionBackend } from './baileys/db-session'
import { startWhatsapp } from './baileys/whatsapp'
import { startTelegram } from './telegram/telegram'

const logger = pino({ name: 'worker' })

interface RunningBot {
  botId: string
  channel: string
  stop: () => Promise<void>
  lock: LockHandle
}

const prisma = new PrismaClient()
const redis: Redis = createRedis()
const locks = new LockManager(redis, loadEnv().WORKER_ID)
const dedupe = new DedupeStore(redis)
const usage = new UsageCounter(redis)
const sessionBackend = new DbSessionBackend(prisma)
const running = new Map<string, RunningBot>()
/** Bot id -> timestamp of the last failed start, so a broken bot is not retried every tick. */
const failedAt = new Map<string, number>()
const FAILURE_BACKOFF_MS = 60_000

async function setStatus(botId: string, status: BotStatus): Promise<void> {
  await prisma.botInstance.update({ where: { id: botId }, data: { status, lastSeen: new Date() } })
  await redis.publish(EVENTS.STATUS_UPDATED, JSON.stringify({ botId, status }))
}

async function startBot(bot: {
  id: string
  channel: string
  phoneNumber: string | null
  telegramTokenEnc: string | null
  featureConfigs: { feature: string; config: unknown }[]
}): Promise<void> {
  const lock = await locks.acquire(bot.id)
  if (!lock) {
    logger.info({ botId: bot.id }, 'bot locked by another worker, skipping')
    return
  }

  const features = new Map(bot.featureConfigs.map((c) => [c.feature, c.config as Record<string, unknown>]))

  await setStatus(bot.id, 'STARTING')

  const onMessage = async (messageId: string, text: string, from: string): Promise<void> => {
    if (await dedupe.seen(messageId)) return
    await usage.increment(bot.id)
    await redis.publish(EVENTS.USAGE_INCREMENTED, JSON.stringify({ botId: bot.id, messageId }))
    logger.info({ botId: bot.id, from, text: text.slice(0, 80) }, 'message received')
    const autoReply = features.get('autoReply')
    if (autoReply?.['enabled']) {
      const keywords = (autoReply['keywords'] as string[] | undefined) ?? []
      const matched = keywords.some((k) => text.toLowerCase().includes(k.toLowerCase()))
      if (matched) logger.info({ botId: bot.id, action: 'autoReply' }, 'auto reply triggered')
    }
  }

  const onStatus = (status: string, extra?: Record<string, unknown>): void => {
    void setStatus(bot.id, status as BotStatus)
    void redis.publish(EVENTS.STATUS_UPDATED, JSON.stringify({ botId: bot.id, status, ...(extra ?? {}) }))
  }

  const onQr = (qr: string): void => {
    void redis.publish(EVENTS.QR_RECEIVED, JSON.stringify({ botId: bot.id, qr }))
  }

  let stop: () => Promise<void>
  try {
    if (bot.channel === 'WHATSAPP') {
      stop = await startWhatsapp({
        botId: bot.id,
        phoneNumber: bot.phoneNumber,
        backend: sessionBackend,
        logger,
        onStatus,
        onQr,
        onMessage,
      })
    } else {
      if (!bot.telegramTokenEnc) {
        logger.warn({ botId: bot.id }, 'telegram bot has no token')
        await setStatus(bot.id, 'FAILED')
        await lock.release()
        return
      }
      const token = decrypt(bot.telegramTokenEnc)
      stop = await startTelegram({ botId: bot.id, token, logger, onStatus, onMessage })
    }
  } catch (err) {
    // A failed start must not keep the lock: otherwise no worker can ever retry this bot.
    logger.error({ botId: bot.id, err: (err as Error).message }, 'bot failed to start')
    await setStatus(bot.id, 'FAILED').catch(() => undefined)
    await lock.release().catch(() => undefined)
    throw err
  }

  running.set(bot.id, { botId: bot.id, channel: bot.channel, stop, lock })
  logger.info({ botId: bot.id, channel: bot.channel }, 'bot started')
}

async function stopBot(botId: string): Promise<void> {
  const entry = running.get(botId)
  if (!entry) return
  running.delete(botId)
  await entry.stop().catch(() => undefined)
  await entry.lock.release()
  await setStatus(botId, 'OFFLINE')
  logger.info({ botId }, 'bot stopped')
}

async function syncBots(): Promise<void> {
  const bots = await prisma.botInstance.findMany({ include: { featureConfigs: true } })
  for (const bot of bots) {
    if (!bot.enabled) {
      if (running.has(bot.id)) await stopBot(bot.id)
      continue
    }
    if (running.has(bot.id)) continue
    if (await locks.isHeldByOther(bot.id)) continue
    const lastFailure = failedAt.get(bot.id)
    if (lastFailure && Date.now() - lastFailure < FAILURE_BACKOFF_MS) continue
    await startBot(bot)
      .then(() => failedAt.delete(bot.id))
      .catch((err) => {
        failedAt.set(bot.id, Date.now())
        logger.error({ botId: bot.id, err: (err as Error).message }, 'failed to start bot')
      })
  }
}

async function renewLocks(): Promise<void> {
  for (const entry of running.values()) {
    const ok = await locks.renew(entry.lock)
    if (!ok) {
      logger.warn({ botId: entry.botId }, 'lock lost, stopping bot')
      await stopBot(entry.botId)
    }
  }
}

async function main(): Promise<void> {
  const env = loadEnv()
  logger.info({ workerId: env.WORKER_ID }, 'worker starting')

  const subscriber = createRedis()
  await subscriber.subscribe(EVENTS.CONFIG_UPDATED)
  subscriber.on('message', (channel, message) => {
    if (channel !== EVENTS.CONFIG_UPDATED) return
    void (async () => {
      try {
        const payload = JSON.parse(message) as { botId?: string; deleted?: boolean }
        if (!payload.botId) return
        if (payload.deleted) {
          await stopBot(payload.botId)
          return
        }
        logger.info({ botId: payload.botId }, 'config updated, restarting bot')
        await stopBot(payload.botId)
        await syncBots()
      } catch (err) {
        logger.error({ err: (err as Error).message }, 'failed to apply config update')
      }
    })()
  })

  await syncBots()
  setInterval(() => void syncBots(), 15000)
  setInterval(() => void renewLocks(), env.WORKER_LOCK_RENEW_MS)

  const shutdown = async (): Promise<void> => {
    logger.info('shutting down')
    for (const botId of [...running.keys()]) await stopBot(botId)
    await prisma.$disconnect()
    redis.disconnect()
    subscriber.disconnect()
    process.exit(0)
  }
  process.on('SIGTERM', () => void shutdown())
  process.on('SIGINT', () => void shutdown())
}

void main().catch((err) => {
  logger.error({ err: (err as Error).message }, 'worker crashed')
  process.exit(1)
})
