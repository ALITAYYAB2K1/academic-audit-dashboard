import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { ReportsService } from './reports.service';

@ApiTags('Reports & Audit Dossiers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('cycle/:cycleId/pdf')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN, UserRole.AUDITOR)
  @ApiOperation({
    summary:
      'Download verifiable SHA-256 executive PDF summary report (SUPER_ADMIN, CAMPUS_ADMIN, AUDITOR)',
  })
  async downloadCyclePdf(
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { streamableFile, sha256 } = await this.reportsService.generateCyclePdf(
      cycleId,
      user,
    );
    res.setHeader('X-Report-SHA256', sha256);
    return streamableFile;
  }

  @Get('cycle/:cycleId/csv')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN, UserRole.AUDITOR)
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

  @Get('cycle/:cycleId/department/:departmentId/dossier')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CAMPUS_ADMIN,
    UserRole.AUDITOR,
    UserRole.DEPT_FOCAL_PERSON,
  )
  @ApiOperation({
    summary:
      'Stream full accreditation Audit Dossier ZIP (PDF summary, SHA-256 manifest, checklist evidence & CAP proofs)',
  })
  async downloadDepartmentDossier(
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @Param('departmentId', ParseUUIDPipe) departmentId: string,
    @CurrentUser() user: RequestUser,
    @Res() res: Response,
  ): Promise<void> {
    await this.reportsService.streamDepartmentDossierZip(
      cycleId,
      departmentId,
      user,
      res,
    );
  }
}
