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

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Optional campus UUID filter (SUPER_ADMIN can toggle All Campuses vs a specific campus)',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string;
}
