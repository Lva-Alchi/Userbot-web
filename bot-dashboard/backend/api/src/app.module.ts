import { Module } from '@nestjs/common'
import { PrismaModule } from './db/prisma.module'
import { RedisModule } from './redis/redis.module'
import { AuditModule } from './audit/audit.module'
import { EventsModule } from './events/events.module'
import { AuthModule } from './auth/auth.module'
import { BotsModule } from './bots/bots.module'
import { AdminModule } from './admin/admin.module'
import { HealthModule } from './health/health.module'
import { QueuesModule } from './queues/queues.module'
import { BotStatusGateway } from './events/bot-status.gateway'
import { UsageService } from './usage/usage.service'

@Module({
  imports: [PrismaModule, RedisModule, AuditModule, EventsModule, AuthModule, BotsModule, AdminModule, HealthModule, QueuesModule],
  providers: [BotStatusGateway, UsageService],
})
export class AppModule {}
