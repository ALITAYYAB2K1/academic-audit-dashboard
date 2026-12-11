import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ListDepartmentsQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter departments by campus UUID',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string;

  @ApiPropertyOptional({
    description: 'Search by department code, name, or faculty',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
