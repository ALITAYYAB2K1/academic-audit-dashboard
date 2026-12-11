import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ProgramLevel } from '../../generated/prisma/client';

export class CreateProgramDto {
  @ApiProperty({ example: 'BS-CS', maxLength: 30 })
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code: string;

  @ApiProperty({ example: 'BS Computer Science', maxLength: 180 })
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name: string;

  @ApiProperty({ enum: ProgramLevel, example: ProgramLevel.UNDERGRADUATE })
  @IsEnum(ProgramLevel)
  level: ProgramLevel;

  @ApiPropertyOptional({ example: 'NCEAC', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  accreditationBody?: string;
}
