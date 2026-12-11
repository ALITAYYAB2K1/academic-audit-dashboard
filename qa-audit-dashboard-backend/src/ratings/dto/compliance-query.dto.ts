import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ComplianceQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Audit cycle UUID' })
  @IsUUID()
  cycleId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional department UUID filter',
  })
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}
