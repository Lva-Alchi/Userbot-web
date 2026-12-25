import { PrismaClient } from '@bot/db'
import { decrypt, encrypt } from '@bot/shared'
import type { SessionBackend, StoredSession } from './auth-state'

export class DbSessionBackend implements SessionBackend {
  constructor(private readonly prisma: PrismaClient) {}

  async load(botId: string): Promise<StoredSession | null> {
    const row = await this.prisma.botSession.findUnique({ where: { botId } })
    if (!row) return null
    try {
      return JSON.parse(decrypt(row.stateEnc)) as StoredSession
    } catch {
      return null
    }
  }

  async save(botId: string, state: StoredSession): Promise<void> {
    const stateEnc = encrypt(JSON.stringify(state))
    await this.prisma.botSession.upsert({
      where: { botId },
      update: { stateEnc },
      create: { botId, stateEnc },
    })
  }
}
