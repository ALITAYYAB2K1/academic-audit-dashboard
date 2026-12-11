import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { CreateObservationDto } from './dto/create-observation.dto';
import { ListObservationsQueryDto } from './dto/list-observations-query.dto';
import { SubmitCapDto } from './dto/submit-cap.dto';
import { UploadCapEvidenceDto } from './dto/upload-cap-evidence.dto';
import { VerifyCapDto } from './dto/verify-cap.dto';
import { ObservationsService } from './observations.service';

@ApiTags('Observations & CAP')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('observations')
export class ObservationsController {
  constructor(private readonly observationsService: ObservationsService) {}

  @Post()
  @Roles(UserRole.AUDITOR)
  @ApiOperation({
    summary:
      'Log a new audit observation for an assigned department in an active cycle (AUDITOR only)',
  })
  create(
    @Body() dto: CreateObservationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.observationsService.create(dto, user);
  }

  @Get()
  @ApiOperation({
    summary:
      'List observations with filters, pagination, role scoping, and overdue flags',
  })
  findAll(
    @Query() query: ListObservationsQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.observationsService.findAll(query, user);
  }

  @Get('cap-evidence/:evidenceId/download')
  @ApiOperation({
    summary:
      'Download a CAP proof-of-remediation evidence file (role & campus scoped)',
  })
  downloadCapEvidence(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return this.observationsService.downloadCapEvidence(evidenceId, user);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Get full observation details including CAP, CAP evidences, and chronological audit log timeline',
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.observationsService.findOne(id, user);
  }

  @Post(':id/cap')
  @Roles(UserRole.DEPT_FOCAL_PERSON)
  @ApiOperation({
    summary:
      'Submit or revise a Corrective Action Plan for an OPEN or REOPENED observation (DEPT_FOCAL_PERSON only)',
  })
  submitCap(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitCapDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.observationsService.submitCap(id, dto, user);
  }

  @Post(':id/cap/evidence')
  @Roles(UserRole.DEPT_FOCAL_PERSON)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Upload proof-of-remediation evidence for a submitted/reopened CAP (DEPT_FOCAL_PERSON own department only)',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        notes: { type: 'string' },
      },
    },
  })
  uploadCapEvidence(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadCapEvidenceDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.observationsService.uploadCapEvidence(id, file, dto, user);
  }

  @Patch(':id/verify')
  @Roles(UserRole.AUDITOR)
  @ApiOperation({
    summary:
      'Verify a submitted CAP and either CLOSE or REOPEN the observation (MAJOR_NC closure requires >= 1 CAP proof file)',
  })
  verifyCap(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyCapDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.observationsService.verifyCap(id, dto, user);
  }
}
