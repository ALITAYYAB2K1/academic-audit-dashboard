import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { CycleStatus } from '../../generated/prisma/client';

export class UpdateCycleStatusDto {
  @ApiProperty({
    enum: CycleStatus,
    example: CycleStatus.ACTIVE,
    description: 'Next lifecycle status (DRAFT -> ACTIVE -> COMPLETED -> ARCHIVED)',
  })
  @IsEnum(CycleStatus)
  status: CycleStatus;
}
