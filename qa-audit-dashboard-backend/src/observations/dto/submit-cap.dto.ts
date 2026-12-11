import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class SubmitCapDto {
  @ApiProperty({
    example:
      'Course coordinators were not notified prior to exam printing deadlines.',
  })
  @IsString()
  @IsNotEmpty()
  rootCause: string;

  @ApiProperty({
    example:
      'Institute a mandatory moderation sign-off checklist 5 days before exams and archive signed forms.',
  })
  @IsString()
  @IsNotEmpty()
  correctiveAction: string;

  @ApiProperty({ example: 'Dr. Tariq Mehmood (HoD CS)', maxLength: 150 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  responsiblePerson: string;

  @ApiProperty({ example: '2026-12-25T00:00:00Z' })
  @IsDateString()
  targetDate: string;
}
