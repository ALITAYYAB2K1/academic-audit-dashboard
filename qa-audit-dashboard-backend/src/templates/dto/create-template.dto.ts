import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateTemplateCriterionDto {
  @ApiProperty({ example: 'CR-01', maxLength: 30 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string;

  @ApiProperty({ example: 'Curriculum & OBE', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category: string;

  @ApiProperty({ example: 'Course Files & CLO-PLO Mapping', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiProperty({
    example: 'Complete course folders including syllabus and CLO attainment.',
  })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({
    default: 1,
    minimum: 1,
    maximum: 3,
    description: '1=Standard, 2=High, 3=Critical',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  weight?: number = 1;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number = 0;
}

export class CreateTemplateDto {
  @ApiProperty({ example: 'QEC-CUSTOM-2026', maxLength: 40 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code: string;

  @ApiProperty({ example: 'Custom Law & Humanities Mock Rubric', maxLength: 180 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  name: string;

  @ApiProperty({ example: 'PBC', maxLength: 80 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  accreditationBody: string;

  @ApiProperty({ example: 'Custom checklist template for PBC readiness.' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({ type: [CreateTemplateCriterionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateTemplateCriterionDto)
  items: CreateTemplateCriterionDto[];
}
