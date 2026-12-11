import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CarryForwardDto {
  @ApiProperty({
    format: 'uuid',
    description:
      'Previous AuditCycle UUID whose unresolved observations will be carried forward',
  })
  @IsUUID()
  sourceCycleId: string;
}
