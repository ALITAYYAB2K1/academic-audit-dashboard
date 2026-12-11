import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import {
  CycleStatus,
  ObservationSeverity,
  ObservationStatus,
  RatingSource,
  UserRole,
} from '../generated/prisma/client';
import { isCapOverdue } from '../observations/observation-rules.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  calculateCompliance,
  WeightedRatingInput,
} from '../ratings/compliance.util';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(user: RequestUser, cycleId?: string, campusId?: string) {
    let effectiveCampusId: string | undefined = campusId;
    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (campusId && campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only view dashboard metrics for their own campus',
        );
      }
      effectiveCampusId = user.campusId ?? undefined;
    }

    const cycleVisibilityWhere =
      user.role === UserRole.SUPER_ADMIN
        ? undefined
        : user.campusId
          ? { OR: [{ campusId: null }, { campusId: user.campusId }] }
          : { campusId: null };

    const [activeCyclesCount, availableCycles] = await Promise.all([
      this.prisma.auditCycle.count({
        where: {
          status: CycleStatus.ACTIVE,
          ...cycleVisibilityWhere,
        },
      }),
      this.prisma.auditCycle.findMany({
        where: cycleVisibilityWhere,
        orderBy: { startDate: 'desc' },
        select: {
          id: true,
          title: true,
          academicTerm: true,
          startDate: true,
          endDate: true,
          status: true,
          campusId: true,
        },
      }),
    ]);

    const cycleSelect = {
      id: true,
      title: true,
      academicTerm: true,
      startDate: true,
      endDate: true,
      status: true,
      campusId: true,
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
      if (
        user.role === UserRole.CAMPUS_ADMIN &&
        cycle.campusId !== null &&
        cycle.campusId !== user.campusId
      ) {
        throw new ForbiddenException(
          'Campus Admin cannot view dashboard metrics for another campus cycle',
        );
      }
    } else {
      cycle =
        (await this.prisma.auditCycle.findFirst({
          where: {
            status: CycleStatus.ACTIVE,
            ...cycleVisibilityWhere,
          },
          orderBy: { createdAt: 'desc' },
          select: cycleSelect,
        })) ??
        (await this.prisma.auditCycle.findFirst({
          where: cycleVisibilityWhere,
          orderBy: { createdAt: 'desc' },
          select: cycleSelect,
        }));
    }

    if (!cycle) {
      return {
        cycle: null,
        availableCycles,
        kpis: {
          overallCompliancePercent: 0,
          weightedCompliancePercent: 0,
          selfAssessedCompliancePercent: 0,
          readinessGap: 0,
          activeCyclesCount,
          totalObservations: 0,
          openObservations: 0,
          majorNcOpen: 0,
          minorNcOpen: 0,
          ofiOpen: 0,
          closedObservations: 0,
          overdueCapsCount: 0,
          escalatedCapsCount: 0,
        },
        departmentCompliance: [],
        campusComparison: [],
        cycleTrends: [],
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
        recentLogs: [],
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
    } else if (effectiveCampusId) {
      const campusDepts = await this.prisma.department.findMany({
        where: { campusId: effectiveCampusId },
        select: { id: true },
      });
      scopedDepartmentIds = campusDepts.map((d) => d.id);
    }

    const deptFilter =
      scopedDepartmentIds !== undefined
        ? { id: { in: scopedDepartmentIds } }
        : undefined;
    const deptIdFilter =
      scopedDepartmentIds !== undefined
        ? { departmentId: { in: scopedDepartmentIds } }
        : {};

    const [departments, allRatings, observations, recentLogsRaw] =
      await Promise.all([
        this.prisma.department.findMany({
          where: deptFilter,
          orderBy: [{ campus: { code: 'asc' } }, { code: 'asc' }],
          select: {
            id: true,
            code: true,
            name: true,
            campusId: true,
            campus: {
              select: { id: true, code: true, name: true, city: true },
            },
            _count: { select: { programs: true } },
          },
        }),
        this.prisma.criterionRating.findMany({
          where: {
            cycleId: cycle.id,
            ...deptIdFilter,
          },
          select: {
            departmentId: true,
            rating: true,
            source: true,
            criterion: { select: { weight: true } },
          },
        }),
        this.prisma.observation.findMany({
          where: { cycleId: cycle.id, ...deptIdFilter },
          include: {
            department: {
              select: {
                id: true,
                code: true,
                name: true,
                campusId: true,
                campus: { select: { id: true, code: true, name: true } },
              },
            },
            program: { select: { id: true, code: true, name: true } },
            cap: {
              select: {
                responsiblePerson: true,
                targetDate: true,
                status: true,
                escalatedAt: true,
              },
            },
          },
        }),
        this.prisma.auditLog.findMany({
          where:
            user.role === UserRole.SUPER_ADMIN
              ? undefined
              : user.role === UserRole.CAMPUS_ADMIN && user.campusId
                ? { actor: { campusId: user.campusId } }
                : { actorId: user.userId },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            actor: {
              select: { id: true, fullName: true, email: true, role: true },
            },
          },
        }),
      ]);

    const now = new Date();
    const auditorInputs: WeightedRatingInput[] = [];
    const selfInputs: WeightedRatingInput[] = [];

    const auditorRatingsByDept = new Map<string, WeightedRatingInput[]>();
    const selfRatingsByDept = new Map<string, WeightedRatingInput[]>();

    for (const r of allRatings) {
      const entry: WeightedRatingInput = {
        rating: r.rating,
        weight: r.criterion.weight,
      };
      if (r.source === RatingSource.AUDITOR_RATING) {
        auditorInputs.push(entry);
        const arr = auditorRatingsByDept.get(r.departmentId) ?? [];
        arr.push(entry);
        auditorRatingsByDept.set(r.departmentId, arr);
      } else {
        selfInputs.push(entry);
        const arr = selfRatingsByDept.get(r.departmentId) ?? [];
        arr.push(entry);
        selfRatingsByDept.set(r.departmentId, arr);
      }
    }

    const overallAuditor = calculateCompliance(auditorInputs);
    const overallSelf = calculateCompliance(selfInputs);
    const overallReadinessGap =
      selfInputs.length > 0
        ? Math.round(
            (overallAuditor.weightedCompliancePercent -
              overallSelf.weightedCompliancePercent) *
              100,
          ) / 100
        : 0;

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
    let escalatedCapsCount = 0;

    const overdueCaps: {
      observationId: string;
      title: string;
      severity: ObservationSeverity;
      departmentCode: string;
      departmentName: string;
      campusCode: string;
      programCode: string | null;
      responsiblePerson: string;
      targetDate: Date;
      daysOverdue: number;
      status: ObservationStatus;
      isEscalated: boolean;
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

        if (obs.cap?.escalatedAt) {
          escalatedCapsCount++;
        }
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
          campusCode: obs.department.campus.code,
          programCode: obs.program?.code ?? null,
          responsiblePerson: obs.cap.responsiblePerson,
          targetDate: obs.cap.targetDate,
          daysOverdue,
          status: obs.status,
          isEscalated: Boolean(obs.cap.escalatedAt),
        });
      }
    }

    overdueCaps.sort(
      (a, b) => a.targetDate.getTime() - b.targetDate.getTime(),
    );

    const totalCriteria = cycle._count.criteria;
    const departmentCompliance = departments.map((dept) => {
      const deptAud = auditorRatingsByDept.get(dept.id) ?? [];
      const deptSelf = selfRatingsByDept.get(dept.id) ?? [];
      const audStats = calculateCompliance(deptAud);
      const selfStats = calculateCompliance(deptSelf);
      const gap =
        deptSelf.length > 0
          ? Math.round(
              (audStats.weightedCompliancePercent -
                selfStats.weightedCompliancePercent) *
                100,
            ) / 100
          : 0;

      return {
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.name,
        campusId: dept.campusId,
        campusCode: dept.campus.code,
        campusName: dept.campus.name,
        programsCount: dept._count.programs,
        compliancePercent: audStats.compliancePercent,
        weightedCompliancePercent: audStats.weightedCompliancePercent,
        selfAssessedPercent: selfStats.weightedCompliancePercent,
        readinessGap: gap,
        ratedCriteria: audStats.totalRated,
        totalCriteria,
        openObservations: openObsByDept.get(dept.id) ?? 0,
        overdueCaps: overdueByDept.get(dept.id) ?? 0,
      };
    });

    // Multi-campus rollup when SUPER_ADMIN views all campuses
    let campusComparison: {
      campusId: string;
      campusCode: string;
      campusName: string;
      city: string;
      departmentCount: number;
      compliancePercent: number;
      weightedCompliancePercent: number;
      openObservations: number;
      overdueCaps: number;
    }[] = [];

    if (user.role === UserRole.SUPER_ADMIN && !effectiveCampusId) {
      const byCampus = new Map<
        string,
        {
          campusId: string;
          campusCode: string;
          campusName: string;
          city: string;
          deptIds: string[];
          ratings: WeightedRatingInput[];
          openObservations: number;
          overdueCaps: number;
        }
      >();

      for (const dept of departments) {
        const entry = byCampus.get(dept.campusId) ?? {
          campusId: dept.campus.id,
          campusCode: dept.campus.code,
          campusName: dept.campus.name,
          city: dept.campus.city,
          deptIds: [],
          ratings: [],
          openObservations: 0,
          overdueCaps: 0,
        };
        entry.deptIds.push(dept.id);
        entry.ratings.push(...(auditorRatingsByDept.get(dept.id) ?? []));
        entry.openObservations += openObsByDept.get(dept.id) ?? 0;
        entry.overdueCaps += overdueByDept.get(dept.id) ?? 0;
        byCampus.set(dept.campusId, entry);
      }

      campusComparison = Array.from(byCampus.values())
        .map((c) => {
          const stats = calculateCompliance(c.ratings);
          return {
            campusId: c.campusId,
            campusCode: c.campusCode,
            campusName: c.campusName,
            city: c.city,
            departmentCount: c.deptIds.length,
            compliancePercent: stats.compliancePercent,
            weightedCompliancePercent: stats.weightedCompliancePercent,
            openObservations: c.openObservations,
            overdueCaps: c.overdueCaps,
          };
        })
        .sort((a, b) => a.campusCode.localeCompare(b.campusCode));
    }

    // Cycle-over-Cycle Trends (up to 6 chronological cycles)
    const trendCycles = [...availableCycles]
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
      .slice(-6);

    const trendCycleIds = trendCycles.map((c) => c.id);
    const trendRatings =
      trendCycleIds.length > 0
        ? await this.prisma.criterionRating.findMany({
            where: {
              cycleId: { in: trendCycleIds },
              source: RatingSource.AUDITOR_RATING,
              ...deptIdFilter,
            },
            select: {
              cycleId: true,
              departmentId: true,
              rating: true,
              criterion: { select: { weight: true } },
              department: {
                select: {
                  code: true,
                  campus: { select: { code: true } },
                },
              },
            },
          })
        : [];

    const cycleTrends = trendCycles.map((tc) => {
      const cRatings = trendRatings.filter((r) => r.cycleId === tc.id);
      const overallStats = calculateCompliance(
        cRatings.map((r) => ({ rating: r.rating, weight: r.criterion.weight })),
      );

      const perDept = new Map<
        string,
        {
          departmentCode: string;
          campusCode: string;
          items: WeightedRatingInput[];
        }
      >();
      for (const r of cRatings) {
        const key = `${r.department.campus.code}:${r.department.code}`;
        const bucket = perDept.get(key) ?? {
          departmentCode: r.department.code,
          campusCode: r.department.campus.code,
          items: [],
        };
        bucket.items.push({ rating: r.rating, weight: r.criterion.weight });
        perDept.set(key, bucket);
      }

      return {
        cycleId: tc.id,
        academicTerm: tc.academicTerm,
        title: tc.title,
        overallWeightedPercent: overallStats.weightedCompliancePercent,
        departmentScores: Array.from(perDept.values()).map((d) => ({
          departmentCode: d.departmentCode,
          campusCode: d.campusCode,
          weightedPercent: calculateCompliance(d.items).weightedCompliancePercent,
        })),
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
        campusId: cycle.campusId,
      },
      availableCycles,
      kpis: {
        overallCompliancePercent: overallAuditor.compliancePercent,
        weightedCompliancePercent: overallAuditor.weightedCompliancePercent,
        selfAssessedCompliancePercent: overallSelf.weightedCompliancePercent,
        readinessGap: overallReadinessGap,
        activeCyclesCount,
        totalObservations: observations.length,
        openObservations,
        majorNcOpen,
        minorNcOpen,
        ofiOpen,
        closedObservations,
        overdueCapsCount: overdueCaps.length,
        escalatedCapsCount,
      },
      departmentCompliance,
      campusComparison,
      cycleTrends,
      observationsBySeverity,
      observationsByStatus,
      overdueCaps,
      recentLogs: recentLogsRaw.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        metadata: log.metadata,
        createdAt: log.createdAt,
        actor: log.actor,
      })),
    };
  }
}
