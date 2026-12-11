import { Body, Controller, Get, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { ChecklistQueryDto } from './dto/checklist-query.dto';
import { ComplianceQueryDto } from './dto/compliance-query.dto';
import { UpsertRatingDto } from './dto/upsert-rating.dto';
import { RatingsService } from './ratings.service';

@ApiTags('Ratings & Compliance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Put()
  @Roles(UserRole.AUDITOR, UserRole.DEPT_FOCAL_PERSON)
  @ApiOperation({
    summary:
      'Create or update a criterion rating (AUDITOR saves AUDITOR_RATING; DEPT_FOCAL_PERSON saves SELF_ASSESSMENT)',
  })
  upsert(@Body() dto: UpsertRatingDto, @CurrentUser() user: RequestUser) {
    return this.ratingsService.upsert(dto, user);
  }

  @Get('compliance')
  @ApiOperation({
    summary: 'Get per-department compliance statistics for an audit cycle',
  })
  getCompliance(
    @Query() query: ComplianceQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.ratingsService.getCompliance(query, user);
  }

  @Get('checklist')
  @ApiOperation({
    summary:
      'Get full department audit checklist with evidences, ratings, observations, and compliance score',
  })
  getChecklist(
    @Query() query: ChecklistQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.ratingsService.getChecklist(query, user);
  }
}
