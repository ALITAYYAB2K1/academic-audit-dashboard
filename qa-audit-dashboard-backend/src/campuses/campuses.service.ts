import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCampusDto } from './dto/create-campus.dto';
import { UpdateCampusDto } from './dto/update-campus.dto';

@Injectable()
export class CampusesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async findAll(user: RequestUser) {
    const baseInclude = {
      _count: {
        select: {
          departments: true,
          users: true,
        },
      },
    } as const;

    if (user.role === UserRole.SUPER_ADMIN) {
      return this.prisma.campus.findMany({
        orderBy: { code: 'asc' },
        include: baseInclude,
      });
    }

    const campusIds = new Set<string>();
    if (user.campusId) {
      campusIds.add(user.campusId);
    }

    if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: { auditorId: user.userId },
        select: { department: { select: { campusId: true } } },
      });
      for (const a of assignments) {
        campusIds.add(a.department.campusId);
      }
    } else if (user.role === UserRole.DEPT_FOCAL_PERSON && user.departmentId) {
      const dept = await this.prisma.department.findUnique({
        where: { id: user.departmentId },
        select: { campusId: true },
      });
      if (dept) {
        campusIds.add(dept.campusId);
      }
    }

    if (campusIds.size === 0) {
      return [];
    }

    return this.prisma.campus.findMany({
      where: { id: { in: Array.from(campusIds) } },
      orderBy: { code: 'asc' },
      include: baseInclude,
    });
  }

  async create(dto: CreateCampusDto, actorId: string) {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.campus.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `Campus with code "${normalizedCode}" already exists`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const campus = await tx.campus.create({
        data: {
          code: normalizedCode,
          name: dto.name.trim(),
          city: dto.city.trim(),
          type: dto.type?.trim().toUpperCase() || 'CAMPUS',
        },
        include: {
          _count: {
            select: { departments: true, users: true },
          },
        },
      });

      await this.auditLogService.log(
        {
          actorId,
          action: 'CAMPUS_CREATED',
          entityType: 'Campus',
          entityId: campus.id,
          metadata: {
            code: campus.code,
            name: campus.name,
            city: campus.city,
          },
        },
        tx,
      );

      return campus;
    });
  }

  async update(id: string, dto: UpdateCampusDto, actorId: string) {
    const existing = await this.prisma.campus.findUnique({
      where: { id },
      select: { id: true, code: true },
    });

    if (!existing) {
      throw new NotFoundException(`Campus with ID "${id}" not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.campus.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
          ...(dto.type !== undefined
            ? { type: dto.type.trim().toUpperCase() }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: {
          _count: {
            select: { departments: true, users: true },
          },
        },
      });

      await this.auditLogService.log(
        {
          actorId,
          action: 'CAMPUS_UPDATED',
          entityType: 'Campus',
          entityId: updated.id,
          metadata: {
            code: updated.code,
            isActive: updated.isActive,
          },
        },
        tx,
      );

      return updated;
    });
  }
}
