import { Injectable } from '@nestjs/common';
import { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async findAll(user: RequestUser, cycleId?: string) {
    if (user.role === UserRole.QA_ADMIN) {
      return this.prisma.department.findMany({
        orderBy: { code: 'asc' },
      });
    }

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId) {
        return [];
      }
      return this.prisma.department.findMany({
        where: { id: user.departmentId },
        orderBy: { code: 'asc' },
      });
    }

    // AUDITOR: departments assigned to them across cycles or for a specific cycle
    return this.prisma.department.findMany({
      where: {
        assignments: {
          some: {
            auditorId: user.userId,
            ...(cycleId ? { cycleId } : {}),
          },
        },
      },
      orderBy: { code: 'asc' },
    });
  }

  async create(dto: CreateDepartmentDto, actorId: string) {
    const normalizedCode = dto.code.trim().toUpperCase();

    return this.prisma.$transaction(async (tx) => {
      const department = await tx.department.create({
        data: {
          code: normalizedCode,
          name: dto.name.trim(),
          faculty: dto.faculty.trim(),
        },
      });

      await this.auditLogService.log(
        {
          actorId,
          action: 'DEPARTMENT_CREATED',
          entityType: 'Department',
          entityId: department.id,
          metadata: {
            code: department.code,
            name: department.name,
            faculty: department.faculty,
          },
        },
        tx,
      );

      return department;
    });
  }
}
