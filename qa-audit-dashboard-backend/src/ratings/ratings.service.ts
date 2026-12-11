import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import {
  CycleStatus,
  RatingSource,
  RatingValue,
  UserRole,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { calculateCompliance } from './compliance.util';
import { ChecklistQueryDto } from './dto/checklist-query.dto';
import { ComplianceQueryDto } from './dto/compliance-query.dto';
import { UpsertRatingDto } from './dto/upsert-rating.dto';

@Injectable()
export class RatingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async upsert(dto: UpsertRatingDto, user: RequestUser) {
    const isSelfAssessment = user.role === UserRole.DEPT_FOCAL_PERSON;
    const source = isSelfAssessment
      ? RatingSource.SELF_ASSESSMENT
      : RatingSource.AUDITOR_RATING;

    if (isSelfAssessment) {
      if (!user.departmentId || user.departmentId !== dto.departmentId) {
        throw new ForbiddenException(
          'Department focal persons can only submit self-assessments for their own department',
        );
      }
    }

    const [cycle, criterion, assignment] = await Promise.all([
      this.prisma.auditCycle.findUnique({
        where: { id: dto.cycleId },
        select: { id: true, status: true },
      }),
      this.prisma.criterion.findFirst({
        where: { id: dto.criterionId, cycleId: dto.cycleId },
        select: { id: true, code: true },
      }),
      isSelfAssessment
        ? Promise.resolve({ id: 'self' })
        : this.prisma.auditAssignment.findUnique({
            where: {
              cycleId_departmentId_auditorId: {
                cycleId: dto.cycleId,
                departmentId: dto.departmentId,
                auditorId: user.userId,
              },
            },
            select: { id: true },
          }),
    ]);

    if (!cycle) {
      throw new NotFoundException(
        `Audit cycle with ID "${dto.cycleId}" not found`,
      );
    }

    if (cycle.status !== CycleStatus.ACTIVE) {
      throw new BadRequestException(
        'Criteria can only be rated while the audit cycle is ACTIVE',
      );
    }

    if (!isSelfAssessment && !assignment) {
      throw new ForbiddenException(
        'You are not assigned as an auditor for this department in this cycle',
      );
    }

    if (!criterion) {
      throw new BadRequestException(
        'Specified criterion does not belong to the target audit cycle',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const rating = await tx.criterionRating.upsert({
        where: {
          cycleId_departmentId_criterionId_source: {
            cycleId: dto.cycleId,
            departmentId: dto.departmentId,
            criterionId: dto.criterionId,
            source,
          },
        },
        update: {
          ratedById: user.userId,
          rating: dto.rating,
          remarks: dto.remarks?.trim() ?? null,
        },
        create: {
          cycleId: dto.cycleId,
          departmentId: dto.departmentId,
          criterionId: dto.criterionId,
          ratedById: user.userId,
          source,
          rating: dto.rating,
          remarks: dto.remarks?.trim() ?? null,
        },
        include: {
          criterion: { select: { id: true, code: true, title: true, weight: true } },
          department: { select: { id: true, code: true, name: true } },
          ratedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: isSelfAssessment
            ? 'SELF_ASSESSMENT_SAVED'
            : 'RATING_UPSERTED',
          entityType: 'CriterionRating',
          entityId: rating.id,
          metadata: {
            cycleId: dto.cycleId,
            departmentId: dto.departmentId,
            criterionId: dto.criterionId,
            criterionCode: criterion.code,
            source,
            rating: dto.rating,
          },
        },
        tx,
      );

      return rating;
    });
  }

  async getCompliance(query: ComplianceQueryDto, user: RequestUser) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id: query.cycleId },
      select: {
        id: true,
        title: true,
        academicTerm: true,
        status: true,
        _count: { select: { criteria: true } },
      },
    });

    if (!cycle) {
      throw new NotFoundException(
        `Audit cycle with ID "${query.cycleId}" not found`,
      );
    }

    let departmentIds: string[] | undefined;

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId) {
        return { cycle, departments: [] };
      }
      if (query.departmentId && query.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only view compliance for your own department',
        );
      }
      departmentIds = [user.departmentId];
    } else if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: { cycleId: query.cycleId, auditorId: user.userId },
        select: { departmentId: true },
      });
      const assignedIds = assignments.map((a) => a.departmentId);

      if (query.departmentId) {
        if (!assignedIds.includes(query.departmentId)) {
          throw new ForbiddenException(
            'You are not assigned to this department in this cycle',
          );
        }
        departmentIds = [query.departmentId];
      } else {
        departmentIds = assignedIds;
      }
    } else if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId) {
        return { cycle, departments: [] };
      }
      const campusDepts = await this.prisma.department.findMany({
        where: { campusId: user.campusId },
        select: { id: true },
      });
      const campusDeptIds = campusDepts.map((d) => d.id);
      if (query.departmentId) {
        if (!campusDeptIds.includes(query.departmentId)) {
          throw new ForbiddenException(
            'Campus Admin can only view compliance for departments in their own campus',
          );
        }
        departmentIds = [query.departmentId];
      } else {
        departmentIds = campusDeptIds;
      }
    } else if (query.departmentId) {
      departmentIds = [query.departmentId];
    }

    const [departments, ratings] = await Promise.all([
      this.prisma.department.findMany({
        where:
          departmentIds !== undefined ? { id: { in: departmentIds } } : undefined,
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, faculty: true },
      }),
      this.prisma.criterionRating.findMany({
        where: {
          cycleId: query.cycleId,
          source: RatingSource.AUDITOR_RATING,
          ...(departmentIds !== undefined
            ? { departmentId: { in: departmentIds } }
            : {}),
        },
        select: {
          departmentId: true,
          rating: true,
          criterion: { select: { weight: true } },
        },
      }),
    ]);

    const ratingsByDept = new Map<
      string,
      Array<{ rating: RatingValue; weight: number }>
    >();
    for (const r of ratings) {
      const list = ratingsByDept.get(r.departmentId) ?? [];
      list.push({ rating: r.rating, weight: r.criterion.weight });
      ratingsByDept.set(r.departmentId, list);
    }

    return {
      cycle: {
        id: cycle.id,
        title: cycle.title,
        academicTerm: cycle.academicTerm,
        status: cycle.status,
        totalCriteria: cycle._count.criteria,
      },
      departments: departments.map((dept) => {
        const stats = calculateCompliance(ratingsByDept.get(dept.id) ?? []);
        return {
          department: dept,
          totalCriteria: cycle._count.criteria,
          ...stats,
        };
      }),
    };
  }

  async getChecklist(query: ChecklistQueryDto, user: RequestUser) {
    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId || query.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only view the audit checklist for your own department',
        );
      }
    } else if (user.role === UserRole.AUDITOR) {
      const assignment = await this.prisma.auditAssignment.findUnique({
        where: {
          cycleId_departmentId_auditorId: {
            cycleId: query.cycleId,
            departmentId: query.departmentId,
            auditorId: user.userId,
          },
        },
        select: { id: true },
      });

      if (!assignment) {
        throw new ForbiddenException(
          'You are not assigned to this department in this audit cycle',
        );
      }
    }

    const [cycle, department] = await Promise.all([
      this.prisma.auditCycle.findUnique({
        where: { id: query.cycleId },
        select: {
          id: true,
          title: true,
          academicTerm: true,
          startDate: true,
          endDate: true,
          status: true,
        },
      }),
      this.prisma.department.findUnique({
        where: { id: query.departmentId },
        select: {
          id: true,
          code: true,
          name: true,
          faculty: true,
          campusId: true,
          campus: { select: { id: true, code: true, name: true } },
          programs: {
            where: { isActive: true },
            orderBy: { code: 'asc' },
            select: {
              id: true,
              code: true,
              name: true,
              level: true,
              accreditationBody: true,
            },
          },
        },
      }),
    ]);

    if (!cycle) {
      throw new NotFoundException(
        `Audit cycle with ID "${query.cycleId}" not found`,
      );
    }

    if (!department) {
      throw new NotFoundException(
        `Department with ID "${query.departmentId}" not found`,
      );
    }

    if (
      user.role === UserRole.CAMPUS_ADMIN &&
      department.campusId !== user.campusId
    ) {
      throw new ForbiddenException(
        'Campus Admin can only view audit checklists for departments in their own campus',
      );
    }

    const criteria = await this.prisma.criterion.findMany({
      where: { cycleId: query.cycleId },
      orderBy: { sortOrder: 'asc' },
      include: {
        evidences: {
          where: {
            cycleId: query.cycleId,
            departmentId: query.departmentId,
          },
          orderBy: [{ version: 'desc' }, { uploadedAt: 'desc' }],
          include: {
            program: {
              select: { id: true, code: true, name: true, level: true },
            },
            uploadedBy: {
              select: { id: true, fullName: true, email: true },
            },
            reviewedBy: {
              select: { id: true, fullName: true, email: true },
            },
          },
        },
        ratings: {
          where: {
            cycleId: query.cycleId,
            departmentId: query.departmentId,
          },
          include: {
            ratedBy: {
              select: { id: true, fullName: true, email: true },
            },
          },
        },
        observations: {
          where: {
            cycleId: query.cycleId,
            departmentId: query.departmentId,
          },
          orderBy: { createdAt: 'desc' },
          include: {
            program: {
              select: { id: true, code: true, name: true, level: true },
            },
            auditor: {
              select: { id: true, fullName: true, email: true },
            },
            cap: {
              include: {
                evidences: {
                  orderBy: { uploadedAt: 'desc' },
                  include: {
                    uploadedBy: {
                      select: { id: true, fullName: true, email: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const auditorRatingInputs: Array<{ rating: RatingValue; weight: number }> = [];
    const selfRatingInputs: Array<{ rating: RatingValue; weight: number }> = [];

    const formattedCriteria = criteria.map(({ ratings, ...criterion }) => {
      const auditorRating =
        ratings.find((r) => r.source === RatingSource.AUDITOR_RATING) ?? null;
      const selfRating =
        ratings.find((r) => r.source === RatingSource.SELF_ASSESSMENT) ?? null;

      if (auditorRating) {
        auditorRatingInputs.push({
          rating: auditorRating.rating,
          weight: criterion.weight,
        });
      }
      if (selfRating) {
        selfRatingInputs.push({
          rating: selfRating.rating,
          weight: criterion.weight,
        });
      }

      return {
        ...criterion,
        rating: auditorRating,
        auditorRating,
        selfRating,
      };
    });

    const auditorCompliance = calculateCompliance(auditorRatingInputs);
    const selfCompliance = calculateCompliance(selfRatingInputs);
    const readinessGap =
      Math.round(
        (auditorCompliance.weightedCompliancePercent -
          selfCompliance.weightedCompliancePercent) *
          100,
      ) / 100;

    return {
      cycle,
      department,
      compliance: auditorCompliance,
      auditorCompliance,
      selfCompliance,
      readinessGap,
      criteria: formattedCriteria,
    };
  }
}
