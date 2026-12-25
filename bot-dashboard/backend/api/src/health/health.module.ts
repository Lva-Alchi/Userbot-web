import { Controller, Get, Module } from '@nestjs/common'
import { PrismaService } from '../db/prisma.service'
import { RedisService } from '../redis/redis.module'

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly redis: RedisService) {}

  @Get()
  live(): unknown {
    return { status: 'ok', uptime: process.uptime(), ts: new Date().toISOString() }
  }

  @Get('ready')
  async ready(): Promise<unknown> {
    const checks: Record<string, string> = {}
    let healthy = true
    try {
      await this.prisma.$queryRaw`SELECT 1`
      checks['db'] = 'ok'
    } catch {
      checks['db'] = 'error'
      healthy = false
    }
    try {
      checks['redis'] = (await this.redis.ping()) ? 'ok' : 'error'
      if (checks['redis'] !== 'ok') healthy = false
    } catch {
      checks['redis'] = 'error'
      healthy = false
    }
    return { status: healthy ? 'ok' : 'degraded', checks, ts: new Date().toISOString() }
  }

  @Get('metrics')
  metrics(): string {
    const mem = process.memoryUsage()
    return [
      '# HELP process_resident_memory_bytes Resident memory',
      '# TYPE process_resident_memory_bytes gauge',
      `process_resident_memory_bytes ${mem.rss}`,
      '# HELP process_uptime_seconds Uptime',
      '# TYPE process_uptime_seconds counter',
      `process_uptime_seconds ${process.uptime()}`,
      '',
    ].join('\n')
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
