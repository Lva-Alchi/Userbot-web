import { describe, it, expect, vi, beforeEach } from 'vitest'
import { BadRequestException } from '@nestjs/common'
import { BotsService } from './bots.service'

const prismaMock = {
  botInstance: {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  botFeatureConfig: { upsert: vi.fn() },
}

const redisMock = {
  publish: vi.fn().mockResolvedValue(1),
  getClient: () => ({ hset: vi.fn().mockResolvedValue(1), hget: vi.fn().mockResolvedValue(null), del: vi.fn() }),
}

const auditMock = { record: vi.fn().mockResolvedValue(undefined) }

function makeService(): BotsService {
  return new BotsService(prismaMock as never, redisMock as never, auditMock as never)
}

describe('BotsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.botInstance.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'bot-1',
      name: data['name'],
      channel: data['channel'],
      phoneNumber: data['phoneNumber'] ?? null,
      telegramTokenEnc: data['telegramTokenEnc'] ?? null,
      status: 'OFFLINE',
      enabled: true,
      lastSeen: null,
      createdAt: new Date(),
      featureConfigs: [],
    }))
  })

  it('requires a phone number for WhatsApp bots', async () => {
    const svc = makeService()
    await expect(
      svc.create('user-1', false, { name: 'wa', channel: 'WHATSAPP', features: {} })
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('requires a token for Telegram bots', async () => {
    const svc = makeService()
    await expect(
      svc.create('user-1', false, { name: 'tg', channel: 'TELEGRAM', features: {} })
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('rejects a feature that does not belong to the channel', async () => {
    const svc = makeService()
    await expect(
      svc.create('user-1', false, {
        name: 'wa',
        channel: 'WHATSAPP',
        phoneNumber: '+628123456789',
        features: { commands: { enabled: true } },
      })
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('rejects an invalid feature config', async () => {
    const svc = makeService()
    await expect(
      svc.create('user-1', false, {
        name: 'wa',
        channel: 'WHATSAPP',
        phoneNumber: '+628123456789',
        features: { autoReply: { delayMs: 999999 } },
      })
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('creates a bot with validated config and publishes the event', async () => {
    const svc = makeService()
    const dto = await svc.create('user-1', false, {
      name: 'wa',
      channel: 'WHATSAPP',
      phoneNumber: '+628123456789',
      features: { autoReply: { enabled: true, keywords: ['hi'], response: 'hello' } },
    })
    expect(dto.id).toBe('bot-1')
    expect(redisMock.publish).toHaveBeenCalledWith('bot.config.updated', { botId: 'bot-1' })
    expect(auditMock.record).toHaveBeenCalled()
  })

  it('forbids access to another user bot', async () => {
    prismaMock.botInstance.findUnique.mockResolvedValue({
      id: 'bot-1',
      userId: 'other',
      channel: 'WHATSAPP',
      featureConfigs: [],
    })
    const svc = makeService()
    await expect(svc.get('user-1', false, 'bot-1')).rejects.toThrow(/Not your bot/)
  })
})
