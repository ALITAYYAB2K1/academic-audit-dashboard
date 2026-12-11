import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UploadCapEvidenceDto {
  @ApiPropertyOptional({
    example: 'Signed moderation forms for AI-301, AI-304, AI-402',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
