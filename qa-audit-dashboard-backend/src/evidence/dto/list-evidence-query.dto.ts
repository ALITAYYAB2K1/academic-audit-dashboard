import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ListEvidenceQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Audit cycle UUID' })
  @IsUUID()
  cycleId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter by department UUID (scoped by caller role)',
  })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter by criterion UUID',
  })
  @IsOptional()
  @IsUUID()
  criterionId?: string;
}
