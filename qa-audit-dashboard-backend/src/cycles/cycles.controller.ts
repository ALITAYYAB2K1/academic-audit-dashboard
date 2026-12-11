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
import { CarryForwardDto } from './dto/carry-forward.dto';
import { CloneTemplateDto } from './dto/clone-template.dto';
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
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.findOne(id, user);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Create a new audit cycle (SUPER_ADMIN university-wide or campus; CAMPUS_ADMIN own campus only)',
  })
  create(@Body() dto: CreateCycleDto, @CurrentUser() user: RequestUser) {
    return this.cyclesService.create(dto, user);
  }

  @Patch(':id/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Transition audit cycle lifecycle status (DRAFT -> ACTIVE -> COMPLETED -> ARCHIVED)',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCycleStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.updateStatus(id, dto, user);
  }

  @Post(':id/criteria')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Add a checklist criterion to an audit cycle (SUPER_ADMIN, CAMPUS_ADMIN for own campus cycle)',
  })
  addCriterion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCriterionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.addCriterion(id, dto, user);
  }

  @Delete(':id/criteria/:criterionId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Delete a checklist criterion if no ratings or observations exist',
  })
  removeCriterion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('criterionId', ParseUUIDPipe) criterionId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.removeCriterion(id, criterionId, user);
  }

  @Post(':id/clone-template')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Deep-copy weighted criteria from a ChecklistTemplate into this audit cycle',
  })
  cloneTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloneTemplateDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.cloneTemplate(id, dto, user);
  }

  @Post(':id/carry-forward')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Carry forward unresolved observations from a prior cycle into this cycle (idempotent)',
  })
  carryForward(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CarryForwardDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.carryForward(id, dto, user);
  }

  @Post(':id/assignments')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Assign an auditor to a department in an audit cycle (campus-scoped for CAMPUS_ADMIN)',
  })
  addAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.addAssignment(id, dto, user);
  }

  @Delete(':id/assignments/:assignmentId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Remove an auditor assignment from an audit cycle (campus-scoped for CAMPUS_ADMIN)',
  })
  removeAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cyclesService.removeAssignment(id, assignmentId, user);
  }
}
