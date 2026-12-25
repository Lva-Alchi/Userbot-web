import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { AuthUser } from './auth.guard'
import { ROLES, type Role } from '@bot/shared'

export const ROLES_KEY = 'roles'

export function Roles(...roles: Role[]): MethodDecorator & ClassDecorator {
  return SetMetadata(ROLES_KEY, roles)
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]) ?? [...ROLES]
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>()
    const user = req.user
    if (!user) throw new ForbiddenException('Not authenticated')
    if (!required.includes(user.role as Role)) throw new ForbiddenException('Insufficient role')
    return true
  }
}
