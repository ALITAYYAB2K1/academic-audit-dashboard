import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN, UserRole.AUDITOR)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('cycle/:cycleId/pdf')
  @ApiOperation({
    summary:
      'Download executive PDF summary report for an audit cycle (SUPER_ADMIN, CAMPUS_ADMIN, AUDITOR)',
  })
  downloadCyclePdf(
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @CurrentUser() user: RequestUser,
  ): Promise<StreamableFile> {
    return this.reportsService.generateCyclePdf(cycleId, user);
  }

  @Get('cycle/:cycleId/csv')
  @ApiOperation({
    summary:
      'Download RFC-4180 CSV export of observations and CAPs for an audit cycle (SUPER_ADMIN, CAMPUS_ADMIN, AUDITOR)',
  })
  downloadCycleCsv(
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @CurrentUser() user: RequestUser,
  ): Promise<StreamableFile> {
    return this.reportsService.generateCycleCsv(cycleId, user);
  }
}
