import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { CreateProgramDto } from './dto/create-program.dto';
import { ListDepartmentsQueryDto } from './dto/list-departments-query.dto';

@ApiTags('Departments & Programs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Get()
  @ApiOperation({
    summary:
      'List role-scoped academic departments with their campus and degree programs',
  })
  findAll(
    @Query() query: ListDepartmentsQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.departmentsService.findAll(query, user);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Create a new department (SUPER_ADMIN any campus; CAMPUS_ADMIN own campus only)',
  })
  create(
    @Body() dto: CreateDepartmentDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.departmentsService.create(dto, user);
  }

  @Post(':id/programs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary: 'Add a degree program to a department (SUPER_ADMIN, CAMPUS_ADMIN)',
  })
  addProgram(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateProgramDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.departmentsService.addProgram(id, dto, user);
  }

  @Delete(':id/programs/:programId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN)
  @ApiOperation({
    summary:
      'Delete a degree program (blocks with 409 if evidences/observations reference it)',
  })
  removeProgram(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('programId', ParseUUIDPipe) programId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.departmentsService.removeProgram(id, programId, user);
  }
}
