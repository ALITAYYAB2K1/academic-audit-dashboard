import {
  Body,
  Controller,
  Delete,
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
import { ListEvidenceQueryDto } from './dto/list-evidence-query.dto';
import { ReviewEvidenceDto } from './dto/review-evidence.dto';
import { UploadEvidenceDto } from './dto/upload-evidence.dto';
import { EvidenceService } from './evidence.service';

@ApiTags('Evidence')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('evidence')
export class EvidenceController {
  constructor(private readonly evidenceService: EvidenceService) {}

  @Post()
  @Roles(UserRole.DEPT_FOCAL_PERSON)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Upload evidence document for a criterion in an active cycle (DEPT_FOCAL_PERSON only)',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'cycleId', 'criterionId'],
      properties: {
        file: { type: 'string', format: 'binary' },
        cycleId: { type: 'string', format: 'uuid' },
        criterionId: { type: 'string', format: 'uuid' },
        programId: { type: 'string', format: 'uuid' },
        notes: { type: 'string' },
      },
    },
  })
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadEvidenceDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.evidenceService.upload(file, dto, user);
  }

  @Get()
  @ApiOperation({
    summary: 'List evidence records for a cycle (scoped by caller role)',
  })
  findAll(
    @Query() query: ListEvidenceQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.evidenceService.findAll(query, user);
  }

  @Get(':id/download')
  @ApiOperation({
    summary: 'Download an evidence file (role and assignment scoped)',
  })
  download(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return this.evidenceService.download(id, user);
  }

  @Patch(':id/review')
  @Roles(UserRole.AUDITOR, UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Review uploaded evidence as ACCEPTED or NEEDS_REVISION (AUDITOR assigned to dept, SUPER_ADMIN, or CAMPUS_ADMIN own campus)',
  })
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewEvidenceDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.evidenceService.review(id, dto, user);
  }

  @Delete(':id')
  @Roles(UserRole.DEPT_FOCAL_PERSON, UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Delete an evidence record and its stored file (DEPT_FOCAL_PERSON on ACTIVE cycle, or SUPER_ADMIN/CAMPUS_ADMIN)',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.evidenceService.remove(id, user);
  }
}
