import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { ListDepartmentsQueryDto } from './dto/list-departments-query.dto';

@ApiTags('Departments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Get()
  @ApiOperation({
    summary: 'List departments scoped by caller role (QA_ADMIN, AUDITOR, DEPT_FOCAL_PERSON)',
  })
  findAll(
    @CurrentUser() user: RequestUser,
    @Query() query: ListDepartmentsQueryDto,
  ) {
    return this.departmentsService.findAll(user, query.cycleId);
  }

  @Post()
  @Roles(UserRole.QA_ADMIN)
  @ApiOperation({ summary: 'Create a new academic department (QA_ADMIN only)' })
  create(@Body() dto: CreateDepartmentDto, @CurrentUser() user: RequestUser) {
    return this.departmentsService.create(dto, user.userId);
  }
}
