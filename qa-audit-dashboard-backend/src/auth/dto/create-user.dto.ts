import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserRole } from '../../generated/prisma/client';

export class CreateUserDto {
  @ApiProperty({ example: 'auditor.khi@bu-qa.edu.pk' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({
    example: 'StrongPass123!',
    minLength: 10,
    description:
      'Minimum 10 characters with uppercase, lowercase, digit, and special character',
  })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, {
    message:
      'Password must contain at least one uppercase letter, one lowercase letter, one digit, and one special character',
  })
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
