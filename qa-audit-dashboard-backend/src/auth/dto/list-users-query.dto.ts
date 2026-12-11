import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { UserRole } from '../../generated/prisma/client';

export class ListUsersQueryDto {
  @ApiPropertyOptional({ enum: UserRole, description: 'Filter users by role' })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter users by campus UUID (SUPER_ADMIN only)',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string;
}
