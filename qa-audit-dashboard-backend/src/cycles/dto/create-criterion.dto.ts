import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCriterionDto {
  @ApiProperty({ example: 'CR-07', maxLength: 30 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string;

  @ApiProperty({ example: 'Academic Advising', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category: string;

  @ApiProperty({
    example: 'Student Advising & Probation Tracking Logs',
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiProperty({
    example:
      'Advisor meeting records and academic probation counseling plans are maintained for at-risk students.',
  })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({
    example: 2,
    minimum: 1,
    maximum: 3,
    default: 1,
    description: '1=Standard, 2=High, 3=Critical',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  weight?: number;

  @ApiPropertyOptional({ example: 7, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
