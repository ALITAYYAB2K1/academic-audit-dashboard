import { Injectable, NotFoundException } from '@nestjs/common';
import { RequestUser } from '../common/interfaces/request-user.interface';
import {
  CycleStatus,
  ObservationSeverity,
  ObservationStatus,
  RatingValue,
  UserRole,
} from '../generated/prisma/client';
import { isCapOverdue } from '../observations/observation-rules.util';
import { PrismaService } from '../prisma/prisma.service';
import { calculateCompliance } from '../ratings/compliance.util';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(user: RequestUser, cycleId?: string) {
    const activeCyclesCount = await this.prisma.auditCycle.count({
      where: { status: CycleStatus.ACTIVE },
    });

    const cycleSelect = {
      id: true,
      title: true,
      academicTerm: true,
      startDate: true,
      endDate: true,
      status: true,
      _count: { select: { criteria: true } },
    } as const;

    let cycle;
    if (cycleId) {
      cycle = await this.prisma.auditCycle.findUnique({
        where: { id: cycleId },
        select: cycleSelect,
      });
      if (!cycle) {
        throw new NotFoundException(`Audit cycle with ID "${cycleId}" not found`);
      }
    } else {
      cycle =
        (await this.prisma.auditCycle.findFirst({
          where: { status: CycleStatus.ACTIVE },
          orderBy: { createdAt: 'desc' },
          select: cycleSelect,
        })) ??
        (await this.prisma.auditCycle.findFirst({
          orderBy: { createdAt: 'desc' },
          select: cycleSelect,
        }));
    }

    if (!cycle) {
      return {
        cycle: null,
        kpis: {
          overallCompliancePercent: 0,
          activeCyclesCount,
          totalObservations: 0,
          openObservations: 0,
          majorNcOpen: 0,
          minorNcOpen: 0,
          ofiOpen: 0,
          closedObservations: 0,
          overdueCapsCount: 0,
        },
        departmentCompliance: [],
        observationsBySeverity: {
          [ObservationSeverity.MAJOR_NC]: 0,
          [ObservationSeverity.MINOR_NC]: 0,
          [ObservationSeverity.OFI]: 0,
        },
        observationsByStatus: {
          [ObservationStatus.OPEN]: 0,
          [ObservationStatus.CAP_SUBMITTED]: 0,
          [ObservationStatus.VERIFIED_CLOSED]: 0,
          [ObservationStatus.REOPENED]: 0,
        },
        overdueCaps: [],
      };
    }

    let scopedDepartmentIds: string[] | undefined;

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      scopedDepartmentIds = user.departmentId ? [user.departmentId] : [];
    } else if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: { cycleId: cycle.id, auditorId: user.userId },
        select: { departmentId: true },
      });
      scopedDepartmentIds = assignments.map((a) => a.departmentId);
    }

    const deptFilter =
      scopedDepartmentIds !== undefined
        ? { id: { in: scopedDepartmentIds } }
        : undefined;
    const deptIdFilter =
      scopedDepartmentIds !== undefined
        ? { departmentId: { in: scopedDepartmentIds } }
        : {};

    const [departments, ratings, observations] = await Promise.all([
      this.prisma.department.findMany({
        where: deptFilter,
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.criterionRating.findMany({
        where: { cycleId: cycle.id, ...deptIdFilter },
        select: { departmentId: true, rating: true },
      }),
      this.prisma.observation.findMany({
        where: { cycleId: cycle.id, ...deptIdFilter },
        include: {
          department: { select: { id: true, code: true, name: true } },
          cap: {
            select: {
              responsiblePerson: true,
              targetDate: true,
              status: true,
            },
          },
        },
      }),
    ]);

    const now = new Date();
    const overallCompliance = calculateCompliance(ratings.map((r) => r.rating));

    const ratingsByDept = new Map<string, RatingValue[]>();
    for (const r of ratings) {
      const arr = ratingsByDept.get(r.departmentId) ?? [];
      arr.push(r.rating);
      ratingsByDept.set(r.departmentId, arr);
    }

    const observationsBySeverity: Record<ObservationSeverity, number> = {
      [ObservationSeverity.MAJOR_NC]: 0,
      [ObservationSeverity.MINOR_NC]: 0,
      [ObservationSeverity.OFI]: 0,
    };

    const observationsByStatus: Record<ObservationStatus, number> = {
      [ObservationStatus.OPEN]: 0,
      [ObservationStatus.CAP_SUBMITTED]: 0,
      [ObservationStatus.VERIFIED_CLOSED]: 0,
      [ObservationStatus.REOPENED]: 0,
    };

    const openObsByDept = new Map<string, number>();
    const overdueByDept = new Map<string, number>();

    let openObservations = 0;
    let majorNcOpen = 0;
    let minorNcOpen = 0;
    let ofiOpen = 0;
    let closedObservations = 0;

    const overdueCaps: {
      observationId: string;
      title: string;
      severity: ObservationSeverity;
      departmentCode: string;
      departmentName: string;
      responsiblePerson: string;
      targetDate: Date;
      daysOverdue: number;
      status: ObservationStatus;
    }[] = [];

    for (const obs of observations) {
      observationsBySeverity[obs.severity]++;
      observationsByStatus[obs.status]++;

      if (obs.status === ObservationStatus.VERIFIED_CLOSED) {
        closedObservations++;
      } else {
        openObservations++;
        openObsByDept.set(
          obs.departmentId,
          (openObsByDept.get(obs.departmentId) ?? 0) + 1,
        );

        if (obs.severity === ObservationSeverity.MAJOR_NC) majorNcOpen++;
        else if (obs.severity === ObservationSeverity.MINOR_NC) minorNcOpen++;
        else if (obs.severity === ObservationSeverity.OFI) ofiOpen++;
      }

      if (obs.cap && isCapOverdue(obs.cap, obs.status, now)) {
        overdueByDept.set(
          obs.departmentId,
          (overdueByDept.get(obs.departmentId) ?? 0) + 1,
        );
        const daysOverdue = Math.max(
          1,
          Math.floor((now.getTime() - obs.cap.targetDate.getTime()) / MS_PER_DAY),
        );
        overdueCaps.push({
          observationId: obs.id,
          title: obs.title,
          severity: obs.severity,
          departmentCode: obs.department.code,
          departmentName: obs.department.name,
          responsiblePerson: obs.cap.responsiblePerson,
          targetDate: obs.cap.targetDate,
          daysOverdue,
          status: obs.status,
        });
      }
    }

    overdueCaps.sort(
      (a, b) => a.targetDate.getTime() - b.targetDate.getTime(),
    );

    const totalCriteria = cycle._count.criteria;
    const departmentCompliance = departments.map((dept) => {
      const deptRatings = ratingsByDept.get(dept.id) ?? [];
      const stats = calculateCompliance(deptRatings);
      return {
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.name,
        compliancePercent: stats.compliancePercent,
        ratedCriteria: stats.totalRated,
        totalCriteria,
        openObservations: openObsByDept.get(dept.id) ?? 0,
        overdueCaps: overdueByDept.get(dept.id) ?? 0,
      };
    });

    return {
      cycle: {
        id: cycle.id,
        title: cycle.title,
        academicTerm: cycle.academicTerm,
        startDate: cycle.startDate,
        endDate: cycle.endDate,
        status: cycle.status,
      },
      kpis: {
        overallCompliancePercent: overallCompliance.compliancePercent,
        activeCyclesCount,
        totalObservations: observations.length,
        openObservations,
        majorNcOpen,
        minorNcOpen,
        ofiOpen,
        closedObservations,
        overdueCapsCount: overdueCaps.length,
      },
      departmentCompliance,
      observationsBySeverity,
      observationsByStatus,
      overdueCaps,
    };
  }
}
