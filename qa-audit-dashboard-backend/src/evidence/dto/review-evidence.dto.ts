import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export type ReviewDecisionStatus = 'ACCEPTED' | 'NEEDS_REVISION';

export class ReviewEvidenceDto {
  @ApiProperty({
    enum: ['ACCEPTED', 'NEEDS_REVISION'],
    example: 'ACCEPTED',
  })
  @IsIn(['ACCEPTED', 'NEEDS_REVISION'])
  reviewStatus: ReviewDecisionStatus;

  @ApiPropertyOptional({
    example: 'Please upload the HoD-signed version of the moderation sheet.',
    description: 'Required when reviewStatus is NEEDS_REVISION',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reviewRemarks?: string;
}
