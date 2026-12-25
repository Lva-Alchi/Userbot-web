import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets'
import { Logger } from '@nestjs/common'
import type { Server, Socket } from 'socket.io'
import { EVENTS } from '@bot/shared'
import { EventsBridge } from '../events/events.bridge'
import { SessionService } from '../auth/session.service'
import { RedisService } from '../redis/redis.module'

interface AuthedSocket extends Socket {
  userId?: string
  role?: string
}

@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class BotStatusGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server
  private readonly logger = new Logger(BotStatusGateway.name)
  private unsubscribe?: () => void

  constructor(
    private readonly events: EventsBridge,
    private readonly sessions: SessionService,
    private readonly redis: RedisService
  ) {}

  handleConnection(socket: AuthedSocket): void {
    const token = socket.handshake.auth?.['token'] ?? socket.handshake.headers?.cookie
    const raw = typeof token === 'string' ? token : undefined
    const cookieToken = raw?.includes('sid=') ? raw.split('sid=')[1]?.split(';')[0] : raw
    const session = cookieToken ? this.sessions.verify(cookieToken) : null
    if (!session) {
      socket.disconnect(true)
      return
    }
    socket.userId = session.userId
    socket.role = session.role
    void socket.join(`user:${session.userId}`)
    if (session.role === 'ADMIN') void socket.join('admins')
  }

  handleDisconnect(): void {
    /* nothing to clean, rooms are per-socket */
  }

  onModuleInit(): void {
    this.unsubscribe = this.events.onEvent((event) => {
      const body = (event.payload ?? {}) as { botId?: string }
      if (!body.botId) return
      void this.emitToOwner(body.botId, event)
    })
  }

  private async emitToOwner(botId: string, event: unknown): Promise<void> {
    const owner = await this.redis.getClient().hget('bot:owner', botId)
    if (owner) this.server?.to(`user:${owner}`).emit((event as { type: string }).type, event)
    this.server?.to('admins').emit((event as { type: string }).type, event)
  }

  onModuleDestroy(): void {
    this.unsubscribe?.()
  }

  emitStatus(botId: string, status: string, extra?: unknown): void {
    const event = { type: EVENTS.STATUS_UPDATED, botId, payload: { status, ...(extra as object) }, ts: new Date().toISOString() }
    this.server?.emit('bot.status.updated', event)
  }
}
