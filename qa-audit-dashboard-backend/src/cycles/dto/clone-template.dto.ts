import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CloneTemplateDto {
  @ApiProperty({
    format: 'uuid',
    description: 'ChecklistTemplate UUID whose criteria will be deep-copied into this cycle',
  })
  @IsUUID()
  templateId: string;
}
