import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CreateAssignmentDto {
  @ApiProperty({ format: 'uuid', description: 'Department UUID' })
  @IsUUID()
  departmentId: string;

  @ApiProperty({ format: 'uuid', description: 'Auditor user UUID' })
  @IsUUID()
  auditorId: string;
}
