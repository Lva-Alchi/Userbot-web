import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../db/prisma.service'
import { AuditAction } from './audit.types'

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name)

  constructor(private readonly prisma: PrismaService) {}

  async record(params: {
    actorId?: string | null
    action: AuditAction
    entity?: string | null
    entityId?: string | null
    payload?: unknown
    ip?: string | null
  }): Promise<void> {
    const entry = {
      actorId: params.actorId ?? null,
      action: params.action,
      entity: params.entity ?? null,
      entityId: params.entityId ?? null,
      payload: (params.payload ?? null) as never,
      ip: params.ip ?? null,
    }
    this.logger.log(JSON.stringify({ scope: 'audit', action: entry.action, entity: entry.entity, entityId: entry.entityId }))
    try {
      await this.prisma.auditLog.create({ data: entry })
    } catch (err) {
      this.logger.error(`Failed to persist audit log: ${(err as Error).message}`)
    }
  }
}
