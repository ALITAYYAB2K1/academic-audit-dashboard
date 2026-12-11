import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { CycleStatus, Prisma, UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { CreateCriterionDto } from './dto/create-criterion.dto';
import { CreateCycleDto } from './dto/create-cycle.dto';
import { UpdateCycleStatusDto } from './dto/update-cycle-status.dto';

const ALLOWED_STATUS_TRANSITIONS: Record<CycleStatus, CycleStatus | null> = {
  [CycleStatus.DRAFT]: CycleStatus.ACTIVE,
  [CycleStatus.ACTIVE]: CycleStatus.COMPLETED,
  [CycleStatus.COMPLETED]: CycleStatus.ARCHIVED,
  [CycleStatus.ARCHIVED]: null,
};

const CAMPUS_SELECT = {
  id: true,
  code: true,
  name: true,
  city: true,
} as const;

@Injectable()
export class CyclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  private assertCanMutateCycle(
    cycle: { campusId: string | null },
    user: RequestUser,
  ) {
    if (user.role === UserRole.SUPER_ADMIN) return;
    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId || cycle.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only modify audit cycles belonging to their own campus',
        );
      }
      return;
    }
    throw new ForbiddenException('Insufficient permissions to modify cycle');
  }

  private buildVisibleCycleWhere(
    user: RequestUser,
    status?: CycleStatus,
  ): Prisma.AuditCycleWhereInput {
    const andConditions: Prisma.AuditCycleWhereInput[] = [];
    if (status) {
      andConditions.push({ status });
    }
    if (user.role !== UserRole.SUPER_ADMIN) {
      if (user.campusId) {
        andConditions.push({
          OR: [{ campusId: null }, { campusId: user.campusId }],
        });
      } else {
        andConditions.push({ campusId: null });
      }
    }
    return andConditions.length > 0 ? { AND: andConditions } : {};
  }

  async findAll(user: RequestUser, status?: CycleStatus) {
    const where = this.buildVisibleCycleWhere(user, status);

    if (user.role === UserRole.AUDITOR) {
      const cycles = await this.prisma.auditCycle.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          campus: { select: CAMPUS_SELECT },
          _count: {
            select: {
              criteria: true,
              assignments: true,
              observations: true,
            },
          },
          assignments: {
            where: { auditorId: user.userId },
            include: {
              department: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  faculty: true,
                  campusId: true,
                },
              },
            },
          },
        },
      });

      return cycles.map(({ assignments, ...cycle }) => ({
        ...cycle,
        assignedDepartments: assignments.map((a) => a.department),
      }));
    }

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId) {
        const cycles = await this.prisma.auditCycle.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          include: {
            campus: { select: CAMPUS_SELECT },
            _count: {
              select: {
                criteria: true,
                assignments: true,
                observations: true,
              },
            },
          },
        });

        return cycles.map((cycle) => ({
          ...cycle,
          departmentAssignmentStatus: {
            assigned: false,
            auditors: [],
          },
        }));
      }

      const cycles = await this.prisma.auditCycle.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          campus: { select: CAMPUS_SELECT },
          _count: {
            select: {
              criteria: true,
              assignments: true,
              observations: true,
            },
          },
          assignments: {
            where: { departmentId: user.departmentId },
            include: {
              auditor: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
          },
        },
      });

      return cycles.map(({ assignments, ...cycle }) => ({
        ...cycle,
        departmentAssignmentStatus: {
          assigned: assignments.length > 0,
          auditors: assignments.map((a) => a.auditor),
        },
      }));
    }

    return this.prisma.auditCycle.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        campus: { select: CAMPUS_SELECT },
        _count: {
          select: {
            criteria: true,
            assignments: true,
            observations: true,
          },
        },
      },
    });
  }

  async findOne(id: string, user: RequestUser) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id },
      include: {
        campus: { select: CAMPUS_SELECT },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
          },
        },
        criteria: {
          orderBy: { sortOrder: 'asc' },
        },
        assignments: {
          where:
            user.role === UserRole.CAMPUS_ADMIN && user.campusId
              ? { department: { campusId: user.campusId } }
              : user.role === UserRole.AUDITOR
                ? { auditorId: user.userId }
                : user.role === UserRole.DEPT_FOCAL_PERSON && user.departmentId
                  ? { departmentId: user.departmentId }
                  : undefined,
          orderBy: { assignedAt: 'asc' },
          include: {
            department: {
              select: {
                id: true,
                code: true,
                name: true,
                faculty: true,
                campusId: true,
                campus: { select: { id: true, code: true, name: true } },
              },
            },
            auditor: {
              select: {
                id: true,
                fullName: true,
                email: true,
                role: true,
              },
            },
          },
        },
        _count: {
          select: {
            criteria: true,
            assignments: true,
            observations: true,
          },
        },
      },
    });

    if (!cycle) {
      throw new NotFoundException(`Audit cycle with ID "${id}" not found`);
    }

    if (
      user.role === UserRole.CAMPUS_ADMIN &&
      cycle.campusId !== null &&
      cycle.campusId !== user.campusId
    ) {
      throw new ForbiddenException(
        'You do not have access to an audit cycle belonging to another campus',
      );
    }

    return cycle;
  }

  async create(dto: CreateCycleDto, user: RequestUser) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('endDate must be strictly after startDate');
    }

    let targetCampusId: string | null = dto.campusId ?? null;
    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId) {
        throw new ForbiddenException(
          'Campus Admin account is not linked to any campus',
        );
      }
      if (dto.campusId && dto.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin cannot create an audit cycle for another campus',
        );
      }
      targetCampusId = user.campusId;
    }

    if (targetCampusId) {
      const campus = await this.prisma.campus.findUnique({
        where: { id: targetCampusId },
        select: { id: true },
      });
      if (!campus) {
        throw new NotFoundException(
          `Campus with ID "${targetCampusId}" not found`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const cycle = await tx.auditCycle.create({
        data: {
          title: dto.title.trim(),
          academicTerm: dto.academicTerm.trim(),
          startDate,
          endDate,
          campusId: targetCampusId,
          createdById: user.userId,
        },
        include: {
          campus: { select: CAMPUS_SELECT },
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'CYCLE_CREATED',
          entityType: 'AuditCycle',
          entityId: cycle.id,
          metadata: {
            title: cycle.title,
            academicTerm: cycle.academicTerm,
            campusId: cycle.campusId,
            status: cycle.status,
          },
        },
        tx,
      );

      return cycle;
    });
  }

  async updateStatus(
    id: string,
    dto: UpdateCycleStatusDto,
    user: RequestUser,
  ) {
    const existing = await this.prisma.auditCycle.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Audit cycle with ID "${id}" not found`);
    }

    this.assertCanMutateCycle(existing, user);

    const allowedNext = ALLOWED_STATUS_TRANSITIONS[existing.status];
    if (allowedNext !== dto.status) {
      const expectedText = allowedNext
        ? `Allowed next status is ${allowedNext}`
        : 'Cycle is already in terminal ARCHIVED state';
      throw new BadRequestException(
        `Invalid status transition from ${existing.status} to ${dto.status}. ${expectedText}.`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.auditCycle.update({
        where: { id },
        data: { status: dto.status },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'CYCLE_STATUS_UPDATED',
          entityType: 'AuditCycle',
          entityId: updated.id,
          metadata: {
            previousStatus: existing.status,
            newStatus: updated.status,
          },
        },
        tx,
      );

      return updated;
    });
  }

  async addCriterion(
    cycleId: string,
    dto: CreateCriterionDto,
    user: RequestUser,
  ) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, campusId: true },
    });

    if (!cycle) {
      throw new NotFoundException(`Audit cycle with ID "${cycleId}" not found`);
    }

    this.assertCanMutateCycle(cycle, user);

    return this.prisma.$transaction(async (tx) => {
      const criterion = await tx.criterion.create({
        data: {
          cycleId,
          code: dto.code.trim().toUpperCase(),
          category: dto.category.trim(),
          title: dto.title.trim(),
          description: dto.description.trim(),
          sortOrder: dto.sortOrder ?? 0,
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'CRITERION_CREATED',
          entityType: 'Criterion',
          entityId: criterion.id,
          metadata: {
            cycleId,
            code: criterion.code,
            category: criterion.category,
          },
        },
        tx,
      );

      return criterion;
    });
  }

  async removeCriterion(
    cycleId: string,
    criterionId: string,
    user: RequestUser,
  ) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id: cycleId },
      select: { id: true, campusId: true },
    });

    if (!cycle) {
      throw new NotFoundException(`Audit cycle with ID "${cycleId}" not found`);
    }

    this.assertCanMutateCycle(cycle, user);

    const criterion = await this.prisma.criterion.findFirst({
      where: { id: criterionId, cycleId },
      include: {
        _count: {
          select: {
            ratings: true,
            observations: true,
          },
        },
      },
    });

    if (!criterion) {
      throw new NotFoundException(
        `Criterion "${criterionId}" not found in audit cycle "${cycleId}"`,
      );
    }

    if (criterion._count.ratings > 0 || criterion._count.observations > 0) {
      throw new ConflictException(
        'Cannot delete criterion because ratings or observations already exist for it',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.criterion.delete({
        where: { id: criterionId },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'CRITERION_DELETED',
          entityType: 'Criterion',
          entityId: criterionId,
          metadata: {
            cycleId,
            code: criterion.code,
          },
        },
        tx,
      );
    });

    return { deleted: true, id: criterionId };
  }

  async addAssignment(
    cycleId: string,
    dto: CreateAssignmentDto,
    user: RequestUser,
  ) {
    const [cycle, department, auditor] = await Promise.all([
      this.prisma.auditCycle.findUnique({
        where: { id: cycleId },
        select: { id: true, campusId: true },
      }),
      this.prisma.department.findUnique({
        where: { id: dto.departmentId },
        select: { id: true, code: true, campusId: true },
      }),
      this.prisma.user.findUnique({
        where: { id: dto.auditorId },
        select: { id: true, role: true, isActive: true, email: true },
      }),
    ]);

    if (!cycle) {
      throw new NotFoundException(`Audit cycle with ID "${cycleId}" not found`);
    }

    if (!department) {
      throw new NotFoundException(
        `Department with ID "${dto.departmentId}" not found`,
      );
    }

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (cycle.campusId !== null && cycle.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin cannot assign auditors in another campus cycle',
        );
      }
      if (department.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only assign auditors to departments within their own campus',
        );
      }
    }

    if (cycle.campusId !== null && department.campusId !== cycle.campusId) {
      throw new BadRequestException(
        'Target department does not belong to the cycle campus',
      );
    }

    if (!auditor || auditor.role !== UserRole.AUDITOR) {
      throw new BadRequestException(
        'Assigned user must exist and have the AUDITOR role',
      );
    }

    if (!auditor.isActive) {
      throw new BadRequestException('Assigned auditor account is inactive');
    }

    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.auditAssignment.create({
        data: {
          cycleId,
          departmentId: dto.departmentId,
          auditorId: dto.auditorId,
        },
        include: {
          department: {
            select: {
              id: true,
              code: true,
              name: true,
              faculty: true,
              campusId: true,
            },
          },
          auditor: {
            select: {
              id: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'AUDITOR_ASSIGNED',
          entityType: 'AuditAssignment',
          entityId: assignment.id,
          metadata: {
            cycleId,
            departmentId: dto.departmentId,
            departmentCode: department.code,
            auditorId: dto.auditorId,
            auditorEmail: auditor.email,
          },
        },
        tx,
      );

      return assignment;
    });
  }

  async removeAssignment(
    cycleId: string,
    assignmentId: string,
    user: RequestUser,
  ) {
    const assignment = await this.prisma.auditAssignment.findFirst({
      where: { id: assignmentId, cycleId },
      include: {
        department: { select: { campusId: true } },
      },
    });

    if (!assignment) {
      throw new NotFoundException(
        `Assignment "${assignmentId}" not found in audit cycle "${cycleId}"`,
      );
    }

    if (
      user.role === UserRole.CAMPUS_ADMIN &&
      assignment.department.campusId !== user.campusId
    ) {
      throw new ForbiddenException(
        'Campus Admin can only remove assignments in their own campus',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.auditAssignment.delete({
        where: { id: assignmentId },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'AUDITOR_UNASSIGNED',
          entityType: 'AuditAssignment',
          entityId: assignmentId,
          metadata: {
            cycleId,
            departmentId: assignment.departmentId,
            auditorId: assignment.auditorId,
          },
        },
        tx,
      );
    });

    return { deleted: true, id: assignmentId };
  }
}
