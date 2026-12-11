import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { MetricsService } from '../../observability/metrics.service';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogParams {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class AuditLogService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly metricsService?: MetricsService,
  ) {}

  async log(params: AuditLogParams, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;
    const record = await client.auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata,
      },
    });
    this.metricsService?.incrementDomainAction(params.action);
    return record;
  }
}
