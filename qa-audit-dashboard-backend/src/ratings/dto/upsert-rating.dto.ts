import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RatingValue } from '../../generated/prisma/client';

export class UpsertRatingDto {
  @ApiProperty({ format: 'uuid', description: 'Active audit cycle UUID' })
  @IsUUID()
  cycleId: string;

  @ApiProperty({ format: 'uuid', description: 'Assigned department UUID' })
  @IsUUID()
  departmentId: string;

  @ApiProperty({ format: 'uuid', description: 'Criterion UUID' })
  @IsUUID()
  criterionId: string;

  @ApiProperty({ enum: RatingValue, example: RatingValue.COMPLIANT })
  @IsEnum(RatingValue)
  rating: RatingValue;

  @ApiPropertyOptional({
    example: 'All sampled course folders verified.',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}
