import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ObservationSeverity } from '../../generated/prisma/client';

export class CreateObservationDto {
  @ApiProperty({ format: 'uuid', description: 'Active audit cycle UUID' })
  @IsUUID()
  cycleId: string;

  @ApiProperty({ format: 'uuid', description: 'Assigned department UUID' })
  @IsUUID()
  departmentId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional degree program UUID belonging to the department',
  })
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiProperty({ format: 'uuid', description: 'Criterion UUID' })
  @IsUUID()
  criterionId: string;

  @ApiProperty({
    enum: ObservationSeverity,
    example: ObservationSeverity.MINOR_NC,
  })
  @IsEnum(ObservationSeverity)
  severity: ObservationSeverity;

  @ApiProperty({
    example: 'Incomplete Exam Moderation Forms for Electives',
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiProperty({
    example:
      'Moderation checklists for two 7th-semester elective papers lacked course coordinator signatures.',
  })
  @IsString()
  @IsNotEmpty()
  description: string;
}
