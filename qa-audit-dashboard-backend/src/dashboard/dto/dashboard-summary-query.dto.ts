import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class DashboardSummaryQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Audit cycle UUID (defaults to most recent ACTIVE cycle, or latest cycle overall)',
  })
  @IsOptional()
  @IsUUID()
  cycleId?: string;
}
