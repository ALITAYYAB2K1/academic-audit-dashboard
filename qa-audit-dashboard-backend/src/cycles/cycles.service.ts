import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { CycleStatus, UserRole } from '../generated/prisma/client';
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

@Injectable()
export class CyclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async findAll(user: RequestUser, status?: CycleStatus) {
    const where = status ? { status } : undefined;

    if (user.role === UserRole.AUDITOR) {
      const cycles = await this.prisma.auditCycle.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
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

  async findOne(id: string) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id },
      include: {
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
          orderBy: { assignedAt: 'asc' },
          include: {
            department: {
              select: {
                id: true,
                code: true,
                name: true,
                faculty: true,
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

    return cycle;
  }

  async create(dto: CreateCycleDto, actorId: string) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('endDate must be strictly after startDate');
    }

    return this.prisma.$transaction(async (tx) => {
      const cycle = await tx.auditCycle.create({
        data: {
          title: dto.title.trim(),
          academicTerm: dto.academicTerm.trim(),
          startDate,
          endDate,
          createdById: actorId,
        },
      });

      await this.auditLogService.log(
        {
          actorId,
          action: 'CYCLE_CREATED',
          entityType: 'AuditCycle',
          entityId: cycle.id,
          metadata: {
            title: cycle.title,
            academicTerm: cycle.academicTerm,
            status: cycle.status,
          },
        },
        tx,
      );

      return cycle;
    });
  }

  async updateStatus(id: string, dto: UpdateCycleStatusDto, actorId: string) {
    const existing = await this.prisma.auditCycle.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Audit cycle with ID "${id}" not found`);
    }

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
          actorId,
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
    actorId: string,
  ) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id: cycleId },
      select: { id: true },
    });

    if (!cycle) {
      throw new NotFoundException(`Audit cycle with ID "${cycleId}" not found`);
    }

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
          actorId,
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
    actorId: string,
  ) {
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
          actorId,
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
    actorId: string,
  ) {
    const [cycle, department, auditor] = await Promise.all([
      this.prisma.auditCycle.findUnique({
        where: { id: cycleId },
        select: { id: true },
      }),
      this.prisma.department.findUnique({
        where: { id: dto.departmentId },
        select: { id: true, code: true },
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
          actorId,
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
    actorId: string,
  ) {
    const assignment = await this.prisma.auditAssignment.findFirst({
      where: { id: assignmentId, cycleId },
    });

    if (!assignment) {
      throw new NotFoundException(
        `Assignment "${assignmentId}" not found in audit cycle "${cycleId}"`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.auditAssignment.delete({
        where: { id: assignmentId },
      });

      await this.auditLogService.log(
        {
          actorId,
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
