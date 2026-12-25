import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common'
import { createBotSchema, updateBotSchema, type Channel } from '@bot/shared'
import { AuthGuard, AuthUser, CurrentUser } from '../auth/auth.guard'
import { CsrfGuard } from '../auth/csrf.guard'
import { RateLimitGuard } from '../common/rate-limit.guard'
import { BotsService } from './bots.service'

@Controller('bots')
@UseGuards(AuthGuard)
export class BotsController {
  constructor(private readonly bots: BotsService) {}

  @Post()
  @UseGuards(CsrfGuard, RateLimitGuard)
  async create(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<unknown> {
    const parsed = createBotSchema.parse(body)
    return this.bots.create(user.userId, user.role === 'ADMIN', {
      name: parsed.name,
      channel: parsed.channel as Channel,
      phoneNumber: parsed.phoneNumber,
      telegramToken: parsed.telegramToken,
      features: parsed.features,
    })
  }

  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<unknown> {
    return this.bots.list(user.userId, user.role === 'ADMIN')
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<unknown> {
    return this.bots.get(user.userId, user.role === 'ADMIN', id)
  }

  @Patch(':id')
  @UseGuards(CsrfGuard, RateLimitGuard)
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: unknown): Promise<unknown> {
    const parsed = updateBotSchema.parse(body)
    return this.bots.update(user.userId, user.role === 'ADMIN', id, parsed)
  }

  @Delete(':id')
  @UseGuards(CsrfGuard, RateLimitGuard)
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<unknown> {
    await this.bots.remove(user.userId, user.role === 'ADMIN', id)
    return { ok: true }
  }
}
