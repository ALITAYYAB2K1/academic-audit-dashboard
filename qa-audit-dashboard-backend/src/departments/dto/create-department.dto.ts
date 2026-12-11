import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateDepartmentDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Target campus UUID (required for SUPER_ADMIN; automatically scoped for CAMPUS_ADMIN)',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string;

  @ApiProperty({ example: 'CS', maxLength: 20 })
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  code: string;

  @ApiProperty({ example: 'Department of Computer Science', maxLength: 150 })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiProperty({
    example: 'School of Engineering & Applied Sciences',
    maxLength: 150,
  })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  faculty: string;
}
