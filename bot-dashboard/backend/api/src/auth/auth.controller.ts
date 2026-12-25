import { Controller, Get, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import type { Request, Response } from 'express'
import { randomBytes } from 'node:crypto'
import { getEnv } from '../config/env'
import { AuditService } from '../audit/audit.service'
import { PrismaService } from '../db/prisma.service'
import { RateLimitGuard } from '../common/rate-limit.guard'
import { CsrfGuard } from './csrf.guard'
import { AuthGuard, CurrentUser, AuthUser } from './auth.guard'
import { GoogleAuthService } from './google-auth.service'
import { SessionService } from './session.service'

const COOKIE_NAME = 'sid'

@Controller('auth')
export class AuthController {
  constructor(
    private readonly sessions: SessionService,
    private readonly google: GoogleAuthService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  @Get('google')
  @UseGuards(RateLimitGuard)
  async googleLogin(@Res() res: Response): Promise<void> {
    // Always mint the state server-side: accepting a caller-supplied value would let
    // an attacker pre-seed it and defeat the OAuth CSRF protection.
    const oauthState = randomBytes(16).toString('base64url')
    res.cookie('oauth_state', oauthState, { httpOnly: true, sameSite: 'lax', secure: false, maxAge: 600000 })
    res.redirect(this.google.buildAuthUrl(oauthState))
  }

  @Get('google/callback')
  @UseGuards(RateLimitGuard)
  async googleCallback(@Query('code') code: string | undefined, @Query('state') state: string | undefined, @Req() req: Request, @Res() res: Response): Promise<void> {
    const expected = req.cookies?.['oauth_state']
    res.clearCookie('oauth_state')
    if (!code) {
      res.status(400).send('Missing authorization code')
      return
    }
    if (!expected || !state || expected !== state) {
      res.status(400).send('Invalid OAuth state')
      return
    }
    const profile = await this.google.verifyCode(code)
    const user = await this.google.upsertUser(profile)
    const { token, csrf } = this.sessions.create(user.id, user.role)
    const env = getEnv()
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      domain: env.COOKIE_DOMAIN || undefined,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    res.cookie('csrf_token', csrf, { httpOnly: false, sameSite: 'lax', secure: env.NODE_ENV === 'production' })
    await this.audit.record({ actorId: user.id, action: 'USER_LOGIN', entity: 'User', entityId: user.id, ip: req.ip })
    res.redirect(`${env.WEB_URL ?? 'http://localhost:3000'}/dashboard`)
  }

  @Post('logout')
  @UseGuards(AuthGuard, CsrfGuard)
  async logout(@CurrentUser() user: AuthUser, @Req() req: Request, @Res() res: Response): Promise<void> {
    await this.audit.record({ actorId: user.userId, action: 'USER_LOGOUT', entity: 'User', entityId: user.userId, ip: req.ip })
    res.clearCookie(COOKIE_NAME)
    res.clearCookie('csrf_token')
    res.json({ ok: true })
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@CurrentUser() user: AuthUser): Promise<unknown> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.userId } })
    if (!dbUser) return { id: user.userId, role: user.role, email: null, name: null, csrfToken: user.csrf }
    return {
      id: dbUser.id,
      role: dbUser.role,
      email: dbUser.email,
      name: dbUser.name,
      avatar: dbUser.avatar,
      csrfToken: user.csrf,
    }
  }
}
