import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ListDepartmentsQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter assigned departments for AUDITOR by audit cycle ID',
  })
  @IsOptional()
  @IsUUID()
  cycleId?: string;
}
