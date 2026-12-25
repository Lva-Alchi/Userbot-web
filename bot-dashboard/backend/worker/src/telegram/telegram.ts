import { Bot } from 'grammy'
import type { Logger } from 'pino'

export interface TelegramRunnerOptions {
  botId: string
  token: string
  logger: Logger
  onStatus: (status: string, extra?: Record<string, unknown>) => void
  onMessage: (messageId: string, text: string, chatId: string) => Promise<void>
}

export async function startTelegram(opts: TelegramRunnerOptions): Promise<() => Promise<void>> {
  const bot = new Bot(opts.token)

  bot.on('message', async (ctx) => {
    const text = ctx.message?.text ?? ''
    if (!text) return
    await opts.onMessage(String(ctx.message?.message_id ?? Date.now()), text, String(ctx.chat?.id ?? ''))
  })

  bot.catch((err) => {
    opts.logger.error({ botId: opts.botId, err: err.message }, 'telegram handler error')
  })

  opts.onStatus('CONNECTING')

  const runner = bot.start({
    onStart: (info) => {
      opts.onStatus('CONNECTED', { username: info.username })
      opts.logger.info({ botId: opts.botId, username: info.username }, 'telegram bot started')
    },
    drop_pending_updates: false,
  })

  // Long polling rejects on an invalid token or a fatal API error. Without this
  // handler the rejection is unhandled and the bot silently stays "CONNECTED".
  runner.catch((err: Error) => {
    opts.logger.error({ botId: opts.botId, err: err.message }, 'telegram polling stopped')
    opts.onStatus('FAILED', { reason: err.message })
  })

  return async () => {
    await bot.stop().catch(() => undefined)
    await runner.catch(() => undefined)
  }
}
