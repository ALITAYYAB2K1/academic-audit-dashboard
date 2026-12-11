import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { Prisma, UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { CreateProgramDto } from './dto/create-program.dto';
import { ListDepartmentsQueryDto } from './dto/list-departments-query.dto';

const DEPT_INCLUDE = {
  campus: {
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
      type: true,
    },
  },
  programs: {
    orderBy: { code: 'asc' as const },
  },
  _count: {
    select: {
      users: true,
      assignments: true,
      observations: true,
      programs: true,
    },
  },
} as const;

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async findAll(query: ListDepartmentsQueryDto, user: RequestUser) {
    const andConditions: Prisma.DepartmentWhereInput[] = [];

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId) {
        return [];
      }
      if (query.campusId && query.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only view departments in their own campus',
        );
      }
      andConditions.push({ campusId: user.campusId });
    } else if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId) {
        return [];
      }
      andConditions.push({ id: user.departmentId });
    } else if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: { auditorId: user.userId },
        select: { departmentId: true },
      });
      const assignedIds = Array.from(
        new Set(assignments.map((a) => a.departmentId)),
      );
      if (assignedIds.length === 0) {
        return [];
      }
      andConditions.push({ id: { in: assignedIds } });
      if (query.campusId) {
        andConditions.push({ campusId: query.campusId });
      }
    } else if (query.campusId) {
      // SUPER_ADMIN with optional campusId filter
      andConditions.push({ campusId: query.campusId });
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { code: { contains: term, mode: 'insensitive' } },
          { name: { contains: term, mode: 'insensitive' } },
          { faculty: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.DepartmentWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    return this.prisma.department.findMany({
      where,
      orderBy: [{ campus: { code: 'asc' } }, { code: 'asc' }],
      include: DEPT_INCLUDE,
    });
  }

  async create(dto: CreateDepartmentDto, user: RequestUser) {
    let targetCampusId: string | undefined = dto.campusId;

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId) {
        throw new ForbiddenException(
          'Campus Admin account is not linked to any campus',
        );
      }
      if (dto.campusId && dto.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin cannot create departments in another campus',
        );
      }
      targetCampusId = user.campusId;
    } else if (!targetCampusId) {
      throw new BadRequestException(
        'campusId is required when creating a department as SUPER_ADMIN',
      );
    }

    const campus = await this.prisma.campus.findUnique({
      where: { id: targetCampusId },
      select: { id: true, code: true },
    });
    if (!campus) {
      throw new NotFoundException(`Campus with ID "${targetCampusId}" not found`);
    }

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.department.findUnique({
      where: {
        campusId_code: {
          campusId: targetCampusId,
          code: normalizedCode,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `Department with code "${normalizedCode}" already exists in campus "${campus.code}"`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const department = await tx.department.create({
        data: {
          campusId: targetCampusId,
          code: normalizedCode,
          name: dto.name.trim(),
          faculty: dto.faculty.trim(),
        },
        include: DEPT_INCLUDE,
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'DEPARTMENT_CREATED',
          entityType: 'Department',
          entityId: department.id,
          metadata: {
            campusId: targetCampusId,
            campusCode: campus.code,
            code: department.code,
            name: department.name,
          },
        },
        tx,
      );

      return department;
    });
  }

  async addProgram(
    departmentId: string,
    dto: CreateProgramDto,
    user: RequestUser,
  ) {
    const department = await this.prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, code: true, campusId: true },
    });

    if (!department) {
      throw new NotFoundException(
        `Department with ID "${departmentId}" not found`,
      );
    }

    if (
      user.role === UserRole.CAMPUS_ADMIN &&
      department.campusId !== user.campusId
    ) {
      throw new ForbiddenException(
        'Campus Admin can only manage programs in departments belonging to their own campus',
      );
    }

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.program.findUnique({
      where: {
        departmentId_code: {
          departmentId,
          code: normalizedCode,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `Program with code "${normalizedCode}" already exists in department "${department.code}"`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const program = await tx.program.create({
        data: {
          departmentId,
          code: normalizedCode,
          name: dto.name.trim(),
          level: dto.level,
          accreditationBody: dto.accreditationBody?.trim() || null,
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'PROGRAM_CREATED',
          entityType: 'Program',
          entityId: program.id,
          metadata: {
            departmentId,
            code: program.code,
            level: program.level,
          },
        },
        tx,
      );

      return program;
    });
  }

  async removeProgram(
    departmentId: string,
    programId: string,
    user: RequestUser,
  ) {
    const department = await this.prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, campusId: true },
    });

    if (!department) {
      throw new NotFoundException(
        `Department with ID "${departmentId}" not found`,
      );
    }

    if (
      user.role === UserRole.CAMPUS_ADMIN &&
      department.campusId !== user.campusId
    ) {
      throw new ForbiddenException(
        'Campus Admin can only remove programs in departments belonging to their own campus',
      );
    }

    const program = await this.prisma.program.findFirst({
      where: { id: programId, departmentId },
      include: {
        _count: {
          select: {
            evidences: true,
            observations: true,
          },
        },
      },
    });

    if (!program) {
      throw new NotFoundException(
        `Program with ID "${programId}" not found in department "${departmentId}"`,
      );
    }

    if (program._count.evidences > 0 || program._count.observations > 0) {
      throw new ConflictException(
        'Cannot delete program because audit evidences or observations reference it',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.program.delete({ where: { id: programId } });
      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'PROGRAM_DELETED',
          entityType: 'Program',
          entityId: programId,
          metadata: {
            departmentId,
            code: program.code,
          },
        },
        tx,
      );
    });

    return { deleted: true, id: programId };
  }
}
