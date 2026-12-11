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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { CyclesService } from './cycles.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { CreateCriterionDto } from './dto/create-criterion.dto';
import { CreateCycleDto } from './dto/create-cycle.dto';
import { ListCyclesQueryDto } from './dto/list-cycles-query.dto';
import { UpdateCycleStatusDto } from './dto/update-cycle-status.dto';

@ApiTags('Audit Cycles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cycles')
export class CyclesController {
  constructor(private readonly cyclesService: CyclesService) {}

  @Get()
  @ApiOperation({
    summary: 'List audit cycles with counts and role-scoped assignment info',
  })
  findAll(
    @CurrentUser() user: RequestUser,
    @Query() query: ListCyclesQueryDto,
  ) {
    return this.cyclesService.findAll(user, query.status);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get full audit cycle details including criteria and assignments',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cyclesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({ summary: 'Create a new audit cycle (QA_ADMIN only)' })
  create(@Body() dto: CreateCycleDto, @CurrentUser() user: RequestUser) {
    return this.cyclesService.create(dto, user.userId);
  }

  @Patch(':id/status')
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({
    summary:
      'Transition audit cycle lifecycle status (DRAFT -> ACTIVE -> COMPLETED -> ARCHIVED)',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCycleStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.updateStatus(id, dto, user.userId);
  }

  @Post(':id/criteria')
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({
    summary: 'Add a checklist criterion to an audit cycle (QA_ADMIN only)',
  })
  addCriterion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCriterionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.addCriterion(id, dto, user.userId);
  }

  @Delete(':id/criteria/:criterionId')
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({
    summary:
      'Delete a checklist criterion if no ratings or observations exist (QA_ADMIN only)',
  })
  removeCriterion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('criterionId', ParseUUIDPipe) criterionId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.removeCriterion(id, criterionId, user.userId);
  }

  @Post(':id/assignments')
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({
    summary: 'Assign an auditor to a department in an audit cycle (QA_ADMIN only)',
  })
  addAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.addAssignment(id, dto, user.userId);
  }

  @Delete(':id/assignments/:assignmentId')
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({
    summary: 'Remove an auditor assignment from an audit cycle (QA_ADMIN only)',
  })
  removeAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.removeAssignment(id, assignmentId, user.userId);
  }
}
