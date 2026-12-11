import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class UploadEvidenceDto {
  @ApiProperty({ format: 'uuid', description: 'Active audit cycle UUID' })
  @IsUUID()
  cycleId: string;

  @ApiProperty({
    format: 'uuid',
    description: 'Criterion UUID belonging to the audit cycle',
  })
  @IsUUID()
  criterionId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional degree program UUID belonging to the department',
  })
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional({
    example: 'Signed course folder checklist for CS-301',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
