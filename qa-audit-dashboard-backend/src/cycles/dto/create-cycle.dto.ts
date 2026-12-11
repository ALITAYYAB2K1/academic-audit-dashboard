import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateCycleDto {
  @ApiProperty({
    example: 'Spring 2027 Pre-Accreditation Mock Audit',
    maxLength: 200,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'Spring-2027', maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  academicTerm: string;

  @ApiProperty({ example: '2027-02-01T00:00:00Z' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2027-03-15T23:59:59Z' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Optional campus UUID. Null/omitted for SUPER_ADMIN creates a university-wide cycle; CAMPUS_ADMIN is locked to own campus.',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string;
}
