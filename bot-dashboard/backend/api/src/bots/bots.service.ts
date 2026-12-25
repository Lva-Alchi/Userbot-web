import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { EVENTS, encrypt, featureAllowedOnChannel, getFeature, validateFeatureConfig, type Channel } from '@bot/shared'
import { PrismaService } from '../db/prisma.service'
import { RedisService } from '../redis/redis.module'
import { AuditService } from '../audit/audit.service'

export interface BotDto {
  id: string
  name: string
  channel: Channel
  phoneNumber: string | null
  status: string
  enabled: boolean
  telegramTokenMasked: string | null
  features: Record<string, unknown>
  lastSeen: string | null
  createdAt: string
}

@Injectable()
export class BotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService
  ) {}

  private mask(token: string | null): string | null {
    if (!token) return null
    if (token.length <= 10) return '••••'
    return `${token.slice(0, 6)}••••${token.slice(-4)}`
  }

  private toDto(bot: {
    id: string
    name: string
    channel: Channel
    phoneNumber: string | null
    telegramTokenEnc: string | null
    status: string
    enabled: boolean
    lastSeen: Date | null
    createdAt: Date
    featureConfigs: { feature: string; config: unknown }[]
  }): BotDto {
    const features: Record<string, unknown> = {}
    for (const cfg of bot.featureConfigs) features[cfg.feature] = cfg.config
    return {
      id: bot.id,
      name: bot.name,
      channel: bot.channel,
      phoneNumber: bot.phoneNumber,
      status: bot.status,
      enabled: bot.enabled,
      // Never expose the ciphertext: only whether a token exists.
      telegramTokenMasked: bot.channel === 'TELEGRAM' && bot.telegramTokenEnc ? 'configured' : null,
      features,
      lastSeen: bot.lastSeen ? bot.lastSeen.toISOString() : null,
      createdAt: bot.createdAt.toISOString(),
    }
  }

  async list(userId: string, isAdmin: boolean): Promise<BotDto[]> {
    const bots = await this.prisma.botInstance.findMany({
      where: isAdmin ? {} : { userId },
      include: { featureConfigs: true },
      orderBy: { createdAt: 'desc' },
    })
    return bots.map((b) => this.toDto(b))
  }

  async get(userId: string, isAdmin: boolean, botId: string): Promise<BotDto> {
    const bot = await this.prisma.botInstance.findUnique({ where: { id: botId }, include: { featureConfigs: true } })
    if (!bot) throw new NotFoundException('Bot not found')
    if (!isAdmin && bot.userId !== userId) throw new ForbiddenException('Not your bot')
    return this.toDto(bot)
  }

  async create(userId: string, isAdmin: boolean, input: {
    name: string
    channel: Channel
    phoneNumber?: string
    telegramToken?: string
    features: Record<string, unknown>
  }): Promise<BotDto> {
    if (input.channel === 'WHATSAPP' && !input.phoneNumber) {
      throw new BadRequestException('phoneNumber is required for WhatsApp bots')
    }
    if (input.channel === 'TELEGRAM' && !input.telegramToken) {
      throw new BadRequestException('telegramToken is required for Telegram bots')
    }

    const validated: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(input.features)) {
      const feature = getFeature(key)
      if (!feature) throw new BadRequestException(`Unknown feature: ${key}`)
      if (!featureAllowedOnChannel(key, input.channel)) {
        throw new BadRequestException(`Feature ${key} is not available for ${input.channel}`)
      }
      const result = validateFeatureConfig(key, value)
      if (!result.success) throw new BadRequestException(result.error)
      validated[key] = result.data
    }

    const bot = await this.prisma.botInstance.create({
      data: {
        userId,
        name: input.name,
        channel: input.channel,
        phoneNumber: input.phoneNumber ?? null,
        telegramTokenEnc: input.telegramToken ? encrypt(input.telegramToken) : null,
        featureConfigs: {
          create: Object.entries(validated).map(([feature, config]) => ({
            feature,
            config: config as never,
          })),
        },
      },
      include: { featureConfigs: true },
    })
    await this.audit.record({ actorId: userId, action: 'BOT_CREATE', entity: 'BotInstance', entityId: bot.id, payload: { channel: bot.channel } })
    await this.redis.getClient().hset('bot:owner', bot.id, userId)
    await this.publishConfigUpdated(bot.id)
    return this.toDto(bot)
  }

  async update(userId: string, isAdmin: boolean, botId: string, input: {
    name?: string
    phoneNumber?: string
    telegramToken?: string
    features?: Record<string, unknown>
    enabled?: boolean
  }): Promise<BotDto> {
    const existing = await this.prisma.botInstance.findUnique({ where: { id: botId } })
    if (!existing) throw new NotFoundException('Bot not found')
    if (!isAdmin && existing.userId !== userId) throw new ForbiddenException('Not your bot')

    const data: Record<string, unknown> = {}
    if (input.name !== undefined) data['name'] = input.name
    if (input.phoneNumber !== undefined) data['phoneNumber'] = input.phoneNumber
    if (input.telegramToken !== undefined) data['telegramTokenEnc'] = encrypt(input.telegramToken)
    if (input.enabled !== undefined) data['enabled'] = input.enabled

    if (input.features) {
      for (const [key, value] of Object.entries(input.features)) {
        const feature = getFeature(key)
        if (!feature) throw new BadRequestException(`Unknown feature: ${key}`)
        if (!featureAllowedOnChannel(key, existing.channel)) {
          throw new BadRequestException(`Feature ${key} is not available for ${existing.channel}`)
        }
        const result = validateFeatureConfig(key, value)
        if (!result.success) throw new BadRequestException(result.error)
        await this.prisma.botFeatureConfig.upsert({
          where: { botId_feature: { botId, feature: key } },
          update: { config: result.data as never },
          create: { botId, feature: key, config: result.data as never },
        })
      }
      await this.audit.record({ actorId: userId, action: 'BOT_CONFIG_UPDATE', entity: 'BotInstance', entityId: botId, payload: { features: Object.keys(input.features) } })
    }

    const bot = await this.prisma.botInstance.update({
      where: { id: botId },
      data: data as never,
      include: { featureConfigs: true },
    })
    await this.audit.record({ actorId: userId, action: 'BOT_UPDATE', entity: 'BotInstance', entityId: botId })
    await this.publishConfigUpdated(botId)
    return this.toDto(bot)
  }

  async remove(userId: string, isAdmin: boolean, botId: string): Promise<void> {
    const existing = await this.prisma.botInstance.findUnique({ where: { id: botId } })
    if (!existing) throw new NotFoundException('Bot not found')
    if (!isAdmin && existing.userId !== userId) throw new ForbiddenException('Not your bot')
    await this.prisma.botInstance.delete({ where: { id: botId } })
    await this.redis.getClient().del(`bot:lock:${botId}`)
    await this.audit.record({ actorId: userId, action: 'BOT_DELETE', entity: 'BotInstance', entityId: botId })
    await this.redis.publish(EVENTS.CONFIG_UPDATED, { botId, deleted: true })
  }

  async publishConfigUpdated(botId: string): Promise<void> {
    await this.redis.publish(EVENTS.CONFIG_UPDATED, { botId })
  }

  async ownerOf(botId: string): Promise<string | null> {
    return this.redis.getClient().hget('bot:owner', botId)
  }
}
