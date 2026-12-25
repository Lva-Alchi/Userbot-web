import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Queue, Worker, Job } from 'bullmq'
import { REDIS_KEYS } from '@bot/shared'
import { RedisService } from '../redis/redis.module'
import { PrismaService } from '../db/prisma.service'

const USAGE_QUEUE = 'usage-rollup'
const BACKUP_QUEUE = 'session-backup'

interface UsageJob {
  botId?: string
  date?: string
  messages?: number
}

@Injectable()
export class QueuesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name)
  private usageQueue?: Queue
  private backupQueue?: Queue
  private usageWorker?: Worker
  private backupWorker?: Worker

  constructor(private readonly redis: RedisService, private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    const connection = this.redis.getClient()
    this.usageQueue = new Queue(USAGE_QUEUE, { connection: connection as never })
    this.backupQueue = new Queue(BACKUP_QUEUE, { connection: connection as never })

    this.usageWorker = new Worker(USAGE_QUEUE, (job) => this.handleUsage(job), { connection: connection as never })
    this.backupWorker = new Worker(BACKUP_QUEUE, (job) => this.handleBackup(job), { connection: connection as never })

    for (const worker of [this.usageWorker, this.backupWorker]) {
      worker.on('failed', (job, err) => {
        this.logger.error(`job ${job?.name ?? 'unknown'} failed: ${err.message}`)
      })
    }

    void this.scheduleRecurring().catch((err: Error) => {
      this.logger.error(`failed to schedule recurring jobs: ${err.message}`)
    })
    this.logger.log('Queues started (usage rollup, session backup)')
  }

  private async handleUsage(job: Job<UsageJob>): Promise<void> {
    // Recurring sweep: roll every bot's Redis counter into the daily table.
    if (job.name === 'rollup-all') {
      const bots = await this.prisma.botInstance.findMany({ select: { id: true } })
      const date = new Date().toISOString().slice(0, 10)
      for (const bot of bots) {
        const raw = await this.redis.getClient().get(REDIS_KEYS.usage(bot.id, date))
        const messages = raw ? Number(raw) : 0
        if (messages <= 0) continue
        await this.prisma.usageDaily.upsert({
          where: { botId_date: { botId: bot.id, date } },
          update: { messages: { increment: messages } },
          create: { botId: bot.id, date, messages },
        })
      }
      return
    }

    const { botId, date, messages } = job.data ?? {}
    if (!botId || !date || !messages) return
    await this.prisma.usageDaily.upsert({
      where: { botId_date: { botId, date } },
      update: { messages: { increment: messages } },
      create: { botId, date, messages },
    })
  }

  private async handleBackup(job: Job<{ botId?: string }>): Promise<void> {
    if (job.name === 'backup-all') {
      await this.prisma.botSession.updateMany({ data: { backupAt: new Date() } })
      return
    }
    const botId = job.data?.botId
    if (!botId) return
    const session = await this.prisma.botSession.findUnique({ where: { botId } })
    if (!session) return
    await this.prisma.botSession.update({
      where: { id: session.id },
      data: { backupAt: new Date(), version: { increment: 1 } },
    })
  }

  private async scheduleRecurring(): Promise<void> {
    await this.usageQueue?.upsertJobScheduler('daily-rollup', { every: 60 * 60 * 1000 }, { name: 'rollup-all', data: {} })
    await this.backupQueue?.upsertJobScheduler('session-backup', { every: 5 * 60 * 1000 }, { name: 'backup-all', data: {} })
  }

  async enqueueUsageRollup(botId: string, date: string, messages: number): Promise<void> {
    await this.usageQueue?.add('rollup', { botId, date, messages })
  }

  async enqueueSessionBackup(botId: string): Promise<void> {
    await this.backupQueue?.add('backup', { botId })
  }

  async enqueueAllSessionBackups(): Promise<void> {
    const sessions = await this.prisma.botSession.findMany({ select: { botId: true } })
    for (const s of sessions) await this.enqueueSessionBackup(s.botId)
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.usageWorker?.close(),
      this.backupWorker?.close(),
      this.usageQueue?.close(),
      this.backupQueue?.close(),
    ])
  }
}
