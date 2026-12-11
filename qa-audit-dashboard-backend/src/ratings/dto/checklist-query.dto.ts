import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ChecklistQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Audit cycle UUID' })
  @IsUUID()
  cycleId: string;

  @ApiProperty({ format: 'uuid', description: 'Department UUID' })
  @IsUUID()
  departmentId: string;
}
