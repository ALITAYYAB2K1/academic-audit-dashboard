import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { CreateTemplateDto } from './dto/create-template.dto';
import { TemplatesService } from './templates.service';

@ApiTags('Checklist Templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @ApiOperation({
    summary:
      'List all reusable accreditation checklist templates with weighted criteria',
  })
  findAll() {
    return this.templatesService.findAll();
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Create a custom checklist template with weighted criteria (SUPER_ADMIN, CAMPUS_ADMIN)',
  })
  create(
    @Body() dto: CreateTemplateDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.templatesService.create(dto, user);
  }

  @Delete(':id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary:
      'Delete a custom checklist template (SUPER_ADMIN only; system templates protected)',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.templatesService.remove(id, user);
  }
}
