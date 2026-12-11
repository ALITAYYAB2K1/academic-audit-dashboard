import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCampusDto {
  @ApiProperty({ example: 'QTA', maxLength: 20 })
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  code: string;

  @ApiProperty({ example: 'Quetta Constituent Campus', maxLength: 180 })
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name: string;

  @ApiProperty({ example: 'Quetta', maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;

  @ApiPropertyOptional({ example: 'CAMPUS', maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  type?: string;
}
