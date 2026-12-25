import makeWASocket, { DisconnectReason, type WASocket, type WAMessage } from '@whiskeysockets/baileys'
import type { Logger } from 'pino'
import { createAuthState, type SessionBackend } from './auth-state'

export interface WhatsappRunnerOptions {
  botId: string
  phoneNumber: string | null
  backend: SessionBackend
  logger: Logger
  onStatus: (status: string, extra?: Record<string, unknown>) => void
  onQr: (qr: string) => void
  onMessage: (messageId: string, text: string, from: string) => Promise<void>
}

const RECONNECT_BASE_MS = 2_000
const RECONNECT_MAX_MS = 60_000

function extractText(message: WAMessage['message']): string | null {
  if (!message) return null
  const extended = message.extendedTextMessage?.text
  if (extended) return extended
  if (message.conversation) return message.conversation
  return null
}

/**
 * Runs a WhatsApp session and reconnects on transient disconnects.
 * The returned stop() is idempotent and cancels any pending reconnect.
 */
export async function startWhatsapp(opts: WhatsappRunnerOptions): Promise<() => Promise<void>> {
  const authState = createAuthState(opts.backend, opts.botId)
  let socket: WASocket | null = null
  let stopped = false
  let attempt = 0
  let timer: NodeJS.Timeout | null = null

  const connect = (): void => {
    if (stopped) return

    const sock = makeWASocket({
      auth: authState as never,
      printQRInTerminal: false,
      browser: ['BotDashboard', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
    })
    socket = sock

    sock.ev.on('creds.update', () => {
      void (async () => {
        try {
          await opts.backend.save(opts.botId, await authState.snapshot())
        } catch (err) {
          opts.logger.error({ botId: opts.botId, err: (err as Error).message }, 'failed to persist session')
        }
      })()
    })

    sock.ev.on('connection.update', (update) => {
      if (stopped) return

      if (update.qr) {
        opts.onQr(update.qr)
        opts.onStatus('CONNECTING', { qr: true })
      }

      if (update.connection === 'open') {
        attempt = 0
        opts.onStatus('CONNECTED')
      }

      if (update.connection === 'close') {
        const code = (update.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)
          ?.output?.statusCode
        const loggedOut = code === DisconnectReason.loggedOut

        opts.logger.warn({ botId: opts.botId, code, loggedOut }, 'whatsapp disconnected')

        if (loggedOut) {
          // The device was unlinked: retrying would loop forever.
          stopped = true
          opts.onStatus('FAILED', { reason: 'logged_out' })
          return
        }

        opts.onStatus('OFFLINE')
        const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS)
        attempt += 1
        timer = setTimeout(() => {
          timer = null
          connect()
        }, delay)
      }
    })

    sock.ev.on('messages.upsert', (event) => {
      void (async () => {
        for (const m of event.messages) {
          const id = m.key?.id
          if (!id) continue
          const text = extractText(m.message)
          if (!text) continue
          try {
            await opts.onMessage(id, text, m.key?.remoteJid ?? 'unknown')
          } catch (err) {
            opts.logger.error({ botId: opts.botId, err: (err as Error).message }, 'failed to handle message')
          }
        }
      })()
    })
  }

  connect()

  return async () => {
    stopped = true
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    try {
      socket?.ev.removeAllListeners('creds.update')
      socket?.ev.removeAllListeners('connection.update')
      socket?.ev.removeAllListeners('messages.upsert')
      socket?.ws?.close()
    } catch {
      /* ignore */
    }
    socket = null
  }
}
