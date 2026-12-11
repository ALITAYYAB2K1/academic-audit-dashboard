import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserRole } from '../../generated/prisma/client';

export class CreateUserDto {
  @ApiProperty({ example: 'auditor.khi@bu-qa.edu.pk' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'Password123!', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiProperty({ example: 'Dr. Tariq Mehmood' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName: string;

  @ApiProperty({
    enum: UserRole,
    example: UserRole.AUDITOR,
  })
  @IsEnum(UserRole)
  role: UserRole;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Target campus UUID (required for CAMPUS_ADMIN/AUDITOR/DEPT_FOCAL_PERSON when called by SUPER_ADMIN; automatically scoped for CAMPUS_ADMIN)',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Department UUID (required for DEPT_FOCAL_PERSON)',
  })
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}
