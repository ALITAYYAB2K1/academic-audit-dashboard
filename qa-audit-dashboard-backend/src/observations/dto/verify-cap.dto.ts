import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export type VerifyDecision = 'CLOSE' | 'REOPEN';

export class VerifyCapDto {
  @ApiProperty({
    enum: ['CLOSE', 'REOPEN'],
    example: 'CLOSE',
    description: 'Auditor verification decision',
  })
  @IsIn(['CLOSE', 'REOPEN'])
  decision: VerifyDecision;

  @ApiPropertyOptional({
    example: 'Signed moderation forms verified in updated course folders.',
    description: 'Required when decision is REOPEN',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}
