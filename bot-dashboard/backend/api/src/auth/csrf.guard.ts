import { BadRequestException, CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { AuthUser } from './auth.guard'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>()
    if (SAFE_METHODS.has(req.method)) return true
    const user = req.user
    if (!user) throw new BadRequestException('Not authenticated')
    const header = req.get('x-csrf-token')
    if (!header || header !== user.csrf) throw new BadRequestException('Invalid CSRF token')
    return true
  }
}
