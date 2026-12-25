'use client'

import { useEffect } from 'react'
import { io, type Socket } from 'socket.io-client'
import { API_URL } from './api'

export interface BotEvent {
  type: string
  botId?: string
  payload?: { status?: string; qr?: string; [key: string]: unknown }
  ts: string
}

export function useBotEvents(onEvent: (event: BotEvent) => void): void {
  useEffect(() => {
    // Same-origin connection: the Socket.IO path is proxied to the API by next.config.ts,
    // so the httpOnly session cookie is sent and the gateway can authenticate it.
    const socket: Socket = io(API_URL || undefined, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    })
    socket.on('bot.status.updated', onEvent)
    socket.on('bot.qr.received', onEvent)
    socket.on('bot.config.updated', onEvent)
    socket.on('bot.usage.incremented', onEvent)
    return () => {
      socket.off('bot.status.updated', onEvent)
      socket.off('bot.qr.received', onEvent)
      socket.off('bot.config.updated', onEvent)
      socket.off('bot.usage.incremented', onEvent)
      socket.disconnect()
    }
  }, [onEvent])
}
