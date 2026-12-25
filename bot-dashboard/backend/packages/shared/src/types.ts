export const CHANNELS = ['WHATSAPP', 'TELEGRAM'] as const
export type Channel = (typeof CHANNELS)[number]

export const BOT_STATUSES = ['OFFLINE', 'STARTING', 'CONNECTED', 'CONNECTING', 'FAILED', 'DISABLED'] as const
export type BotStatus = (typeof BOT_STATUSES)[number]

export const ROLES = ['USER', 'ADMIN'] as const
export type Role = (typeof ROLES)[number]

export const EVENTS = {
  CONFIG_UPDATED: 'bot.config.updated',
  STATUS_UPDATED: 'bot.status.updated',
  QR_RECEIVED: 'bot.qr.received',
  SESSION_STATE: 'bot.session.state',
  USAGE_INCREMENTED: 'bot.usage.incremented'
} as const

export const REDIS_KEYS = {
  botLock: (botId: string) => `bot:lock:${botId}`,
  botHeartbeat: (botId: string) => `bot:heartbeat:${botId}`,
  usage: (botId: string, date: string) => `usage:${botId}:${date}`,
  session: (botId: string) => `bot:session:${botId}`,
  dedupe: (messageId: string) => `dedupe:${messageId}`
} as const

export type BotConfig = Record<string, unknown>

export interface FeatureDef {
  key: string
  channel: Channel
  label: string
  description: string
  configSchema: import('zod').ZodObject<any, any, any, any>
  defaults: Record<string, unknown>
}
