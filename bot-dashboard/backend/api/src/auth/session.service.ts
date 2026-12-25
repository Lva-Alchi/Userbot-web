import { Injectable } from '@nestjs/common'
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import { getEnv } from '../config/env'

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

export interface SessionData {
  userId: string
  role: string
  csrf: string
  issuedAt: number
}

@Injectable()
export class SessionService {
  sign(payload: string): string {
    const secret = getEnv().SESSION_SECRET
    const mac = createHmac('sha256', secret).update(payload).digest('base64url')
    return `${Buffer.from(payload, 'utf8').toString('base64url')}.${mac}`
  }

  verify(token: string): SessionData | null {
    const secret = getEnv().SESSION_SECRET
    const [body, mac] = token.split('.')
    if (!body || !mac) return null
    const expected = createHmac('sha256', secret).update(Buffer.from(body, 'base64url').toString('utf8')).digest('base64url')
    const a = Buffer.from(mac)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    try {
      const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionData
      if (Date.now() - data.issuedAt > SESSION_TTL_SECONDS * 1000) return null
      return data
    } catch {
      return null
    }
  }

  create(userId: string, role: string): { token: string; csrf: string } {
    const csrf = randomBytes(24).toString('base64url')
    const token = this.sign(JSON.stringify({ userId, role, csrf, issuedAt: Date.now() }))
    return { token, csrf }
  }
}
