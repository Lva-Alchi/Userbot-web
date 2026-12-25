import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, Patch, Req, UseGuards } from '@nestjs/common'
import type { Request } from 'express'
import { updateRoleSchema } from '@bot/shared'
import { AuthGuard, CurrentUser, AuthUser } from '../auth/auth.guard'
import { CsrfGuard } from '../auth/csrf.guard'
import { Roles, RolesGuard } from '../auth/roles.guard'
import { PrismaService } from '../db/prisma.service'
import { AuditService } from '../audit/audit.service'
import { BotsService } from '../bots/bots.service'
import { BotsModule } from '../bots/bots.module'

@Controller('admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly bots: BotsService
  ) {}

  @Get('users')
  async users(@CurrentUser() user: AuthUser, @Req() req: Request): Promise<unknown> {
    await this.audit.record({ actorId: user.userId, action: 'ADMIN_VIEW_USERS', entity: 'User', ip: req.ip })
    const users = await this.prisma.user.findMany({
      select: { id: true, email: true, name: true, role: true, avatar: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    return users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() }))
  }

  @Patch('users/:id/role')
  @UseGuards(CsrfGuard)
  async setRole(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: unknown, @Req() req: Request): Promise<unknown> {
    const parsed = updateRoleSchema.parse(body)
    const target = await this.prisma.user.findUnique({ where: { id } })
    if (!target) throw new NotFoundException('User not found')
    if (target.id === user.userId) throw new BadRequestException('Cannot change own role')
    const updated = await this.prisma.user.update({ where: { id }, data: { role: parsed.role } })
    await this.audit.record({
      actorId: user.userId,
      action: 'ADMIN_ROLE_CHANGE',
      entity: 'User',
      entityId: id,
      payload: { from: target.role, to: parsed.role },
      ip: req.ip,
    })
    return { id: updated.id, role: updated.role }
  }

  @Get('bots')
  async allBots(@CurrentUser() user: AuthUser, @Req() req: Request): Promise<unknown> {
    await this.audit.record({ actorId: user.userId, action: 'ADMIN_VIEW_BOTS', entity: 'BotInstance', ip: req.ip })
    return this.bots.list(user.userId, true)
  }
}

@Module({
  imports: [BotsModule],
  controllers: [AdminController],
})
export class AdminModule {}
