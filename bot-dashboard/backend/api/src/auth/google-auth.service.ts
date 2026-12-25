import { Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import { OAuth2Client } from 'google-auth-library'
import { getEnv } from '../config/env'
import { PrismaService } from '../db/prisma.service'
import { SessionService } from './session.service'

interface GoogleProfile {
  googleId: string
  email: string
  name: string
  avatar?: string
}

@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger(GoogleAuthService.name)
  private client = new OAuth2Client()

  constructor(private readonly prisma: PrismaService) {}

  isConfigured(): boolean {
    const env = getEnv()
    return !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET
  }

  buildAuthUrl(state: string): string {
    const env = getEnv()
    this.client = new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI)
    return this.client.generateAuthUrl({
      access_type: 'offline',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account',
    })
  }

  async verifyCode(code: string): Promise<GoogleProfile> {
    const env = getEnv()
    this.client = new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI)
    const { tokens } = await this.client.getToken(code)
    if (!tokens.id_token) throw new UnauthorizedException('Google did not return an id_token')
    const ticket = await this.client.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_CLIENT_ID })
    const payload = ticket.getPayload()
    if (!payload || !payload.sub || !payload.email) throw new UnauthorizedException('Google profile incomplete')
    // An unverified address must never be trusted: it would let anyone claim another user's email.
    if (payload.email_verified !== true) throw new UnauthorizedException('Google email is not verified')
    return {
      googleId: payload.sub,
      email: payload.email,
      name: payload.name ?? payload.email.split('@')[0] ?? 'User',
      avatar: payload.picture,
    }
  }

  async upsertUser(profile: GoogleProfile): Promise<{ id: string; role: string; email: string; name: string }> {
    const existing = await this.prisma.user.findUnique({ where: { googleId: profile.googleId } })
    if (existing) {
      const updated = await this.prisma.user.update({
        where: { id: existing.id },
        data: { email: profile.email, name: profile.name, avatar: profile.avatar },
      })
      return { id: updated.id, role: updated.role, email: updated.email, name: updated.name }
    }
    const byEmail = await this.prisma.user.findUnique({ where: { email: profile.email } })
    if (byEmail) {
      const updated = await this.prisma.user.update({
        where: { id: byEmail.id },
        data: { googleId: profile.googleId, name: profile.name, avatar: profile.avatar },
      })
      return { id: updated.id, role: updated.role, email: updated.email, name: updated.name }
    }
    const created = await this.prisma.user.create({
      data: { googleId: profile.googleId, email: profile.email, name: profile.name, avatar: profile.avatar },
    })
    this.logger.log(`Created user ${created.email} (${created.role})`)
    return { id: created.id, role: created.role, email: created.email, name: created.name }
  }
}
