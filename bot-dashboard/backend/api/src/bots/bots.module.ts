import { Controller, Get, Module, UseGuards } from '@nestjs/common'
import { getFeatures } from '@bot/shared'
import { prisma, type Plan } from '@bot/db'
import { AuthGuard } from '../auth/auth.guard'
import { BotsController } from './bots.controller'
import { BotsService } from './bots.service'

@Controller('plans')
export class PlansController {
  @Get()
  async list(): Promise<unknown> {
    const plans: Plan[] = await prisma.plan.findMany({ orderBy: { priceMonthly: 'asc' } })
    return plans.map((p: Plan) => ({
      id: p.id,
      name: p.name,
      priceMonthly: p.priceMonthly,
      maxBots: p.maxBots,
      maxMessages: p.maxMessages,
    }))
  }
}

@Controller('features')
@UseGuards(AuthGuard)
export class FeaturesController {
  @Get()
  list(): unknown {
    return getFeatures().map((f) => ({
      key: f.key,
      channel: f.channel,
      label: f.label,
      description: f.description,
      defaults: f.defaults,
    }))
  }
}

@Module({
  controllers: [BotsController, PlansController, FeaturesController],
  providers: [BotsService],
  exports: [BotsService],
})
export class BotsModule {}
