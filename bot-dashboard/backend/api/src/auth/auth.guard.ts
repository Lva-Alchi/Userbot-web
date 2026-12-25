import { createParamDecorator, ExecutionContext, ForbiddenException, Injectable, CanActivate } from '@nestjs/common'
import type { Request } from 'express'
import { SessionService } from './session.service'

export interface AuthUser {
  userId: string
  role: string
  csrf: string
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>()
  if (!req.user) throw new ForbiddenException('Not authenticated')
  return req.user
})

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>()
    const token = req.cookies?.['sid']
    if (!token) throw new ForbiddenException('Not authenticated')
    const data = this.sessions.verify(token)
    if (!data) throw new ForbiddenException('Invalid session')
    req.user = { userId: data.userId, role: data.role, csrf: data.csrf }
    return true
  }
}
