import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { CycleStatus } from '../../generated/prisma/client';

export class ListCyclesQueryDto {
  @ApiPropertyOptional({
    enum: CycleStatus,
    description: 'Filter audit cycles by status',
  })
  @IsOptional()
  @IsEnum(CycleStatus)
  status?: CycleStatus;
}
