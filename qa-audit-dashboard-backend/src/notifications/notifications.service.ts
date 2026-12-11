import { Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditLogService } from '../common/services/audit-log.service';
import {
  NotificationType,
  ObservationSeverity,
  ObservationStatus,
  UserRole,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async notify(input: CreateNotificationInput) {
    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      },
    });
  }

  async notifyMany(inputs: CreateNotificationInput[]) {
    if (inputs.length === 0) return;
    await this.prisma.notification.createMany({
      data: inputs.map((i) => ({
        userId: i.userId,
        type: i.type,
        title: i.title,
        message: i.message,
        entityType: i.entityType ?? null,
        entityId: i.entityId ?? null,
      })),
    });
  }

  async getForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return { items, unreadCount };
  }

  async markRead(id: string, userId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Notification with ID "${id}" not found`);
    }

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return { updatedCount: result.count };
  }

  private async getDepartmentFocalUserIds(departmentId: string) {
    const users = await this.prisma.user.findMany({
      where: {
        role: UserRole.DEPT_FOCAL_PERSON,
        departmentId,
        isActive: true,
      },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  @OnEvent('auditor.assigned')
  async handleAuditorAssigned(payload: {
    cycleId: string;
    departmentId: string;
    departmentCode: string;
    auditorId: string;
  }) {
    try {
      await this.notify({
        userId: payload.auditorId,
        type: NotificationType.AUDITOR_ASSIGNED,
        title: `Assigned to Audit Department ${payload.departmentCode}`,
        message: `You have been assigned as an internal auditor for department ${payload.departmentCode}.`,
        entityType: 'AuditCycle',
        entityId: payload.cycleId,
      });
    } catch {
      // Do not break primary request flow on async notification error
    }
  }

  @OnEvent('observation.logged')
  async handleObservationLogged(payload: {
    observationId: string;
    departmentId: string;
    criterionCode: string;
    severity: ObservationSeverity;
    title: string;
    auditorName: string;
  }) {
    try {
      const focalIds = await this.getDepartmentFocalUserIds(payload.departmentId);
      const isMajor = payload.severity === ObservationSeverity.MAJOR_NC;
      await this.notifyMany(
        focalIds.map((userId) => ({
          userId,
          type: NotificationType.OBSERVATION_LOGGED,
          title: isMajor
            ? `[URGENT MAJOR NC] ${payload.criterionCode}: ${payload.title}`
            : `New Finding Logged on ${payload.criterionCode}`,
          message: `${payload.auditorName} logged a ${payload.severity.replace('_', ' ')} observation: "${payload.title}".`,
          entityType: 'Observation',
          entityId: payload.observationId,
        })),
      );
    } catch {
      // Ignore async notification error
    }
  }

  @OnEvent('cap.submitted')
  async handleCapSubmitted(payload: {
    observationId: string;
    cycleId: string;
    departmentId: string;
    title: string;
    submittedByName: string;
  }) {
    try {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: {
          cycleId: payload.cycleId,
          departmentId: payload.departmentId,
        },
        select: { auditorId: true },
      });
      const auditorIds = Array.from(new Set(assignments.map((a) => a.auditorId)));
      await this.notifyMany(
        auditorIds.map((userId) => ({
          userId,
          type: NotificationType.CAP_SUBMITTED,
          title: `CAP Submitted for Verification`,
          message: `${payload.submittedByName} submitted a Corrective Action Plan for "${payload.title}".`,
          entityType: 'Observation',
          entityId: payload.observationId,
        })),
      );
    } catch {
      // Ignore
    }
  }

  @OnEvent('cap.reopened')
  async handleCapReopened(payload: {
    observationId: string;
    departmentId: string;
    title: string;
    remarks: string | null;
    auditorName: string;
  }) {
    try {
      const focalIds = await this.getDepartmentFocalUserIds(payload.departmentId);
      await this.notifyMany(
        focalIds.map((userId) => ({
          userId,
          type: NotificationType.CAP_REOPENED,
          title: `CAP Reopened — Action Required`,
          message: `${payload.auditorName} rejected the CAP for "${payload.title}". Remarks: ${payload.remarks ?? 'See observation details.'}`,
          entityType: 'Observation',
          entityId: payload.observationId,
        })),
      );
    } catch {
      // Ignore
    }
  }

  @OnEvent('cap.closed')
  async handleCapClosed(payload: {
    observationId: string;
    departmentId: string;
    title: string;
    auditorName: string;
  }) {
    try {
      const focalIds = await this.getDepartmentFocalUserIds(payload.departmentId);
      await this.notifyMany(
        focalIds.map((userId) => ({
          userId,
          type: NotificationType.CAP_CLOSED,
          title: `Observation Verified & Closed`,
          message: `${payload.auditorName} verified and closed "${payload.title}".`,
          entityType: 'Observation',
          entityId: payload.observationId,
        })),
      );
    } catch {
      // Ignore
    }
  }

  @OnEvent('evidence.reviewed')
  async handleEvidenceReviewed(payload: {
    evidenceId: string;
    departmentId: string;
    criterionCode: string;
    fileName: string;
    reviewStatus: string;
    reviewRemarks: string | null;
    reviewerName: string;
  }) {
    try {
      const focalIds = await this.getDepartmentFocalUserIds(payload.departmentId);
      await this.notifyMany(
        focalIds.map((userId) => ({
          userId,
          type: NotificationType.EVIDENCE_REVIEWED,
          title: `Evidence ${payload.reviewStatus === 'ACCEPTED' ? 'Accepted' : 'Needs Revision'} (${payload.criterionCode})`,
          message: `${payload.reviewerName} marked "${payload.fileName}" as ${payload.reviewStatus.replace('_', ' ')}${payload.reviewRemarks ? `: ${payload.reviewRemarks}` : '.'}`,
          entityType: 'Evidence',
          entityId: payload.evidenceId,
        })),
      );
    } catch {
      // Ignore
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_8AM, {
    disabled: process.env.NODE_ENV === 'test',
  })
  async runDailyEscalationScan(
    now: Date = new Date(),
    triggeredByUserId?: string,
  ) {
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const threeDaysFromNow = new Date(now.getTime() + 3 * MS_PER_DAY);
    const sevenDaysAgo = new Date(now.getTime() - 7 * MS_PER_DAY);

    // 1. CAPs due within the next 3 days (still open/submitted)
    const dueSoonCaps = await this.prisma.correctiveActionPlan.findMany({
      where: {
        targetDate: { gte: now, lte: threeDaysFromNow },
        observation: {
          status: { not: ObservationStatus.VERIFIED_CLOSED },
        },
      },
      include: {
        observation: {
          select: {
            id: true,
            title: true,
            departmentId: true,
          },
        },
      },
    });

    let dueSoonCount = 0;
    for (const cap of dueSoonCaps) {
      const existingToday = await this.prisma.notification.findFirst({
        where: {
          type: NotificationType.CAP_DUE_SOON,
          entityType: 'Observation',
          entityId: cap.observation.id,
          createdAt: { gte: startOfToday },
        },
        select: { id: true },
      });

      if (existingToday) continue;

      const focalIds = await this.getDepartmentFocalUserIds(
        cap.observation.departmentId,
      );
      if (focalIds.length > 0) {
        await this.notifyMany(
          focalIds.map((userId) => ({
            userId,
            type: NotificationType.CAP_DUE_SOON,
            title: `CAP Target Date Approaching`,
            message: `Corrective Action Plan for "${cap.observation.title}" is due on ${cap.targetDate.toISOString().slice(0, 10)}.`,
            entityType: 'Observation',
            entityId: cap.observation.id,
          })),
        );
        dueSoonCount++;
      }
    }

    // 2. MAJOR_NC CAPs overdue by >= 7 days and not yet escalated
    const overdueMajorCaps = await this.prisma.correctiveActionPlan.findMany({
      where: {
        escalatedAt: null,
        targetDate: { lte: sevenDaysAgo },
        observation: {
          severity: ObservationSeverity.MAJOR_NC,
          status: { not: ObservationStatus.VERIFIED_CLOSED },
        },
      },
      include: {
        observation: {
          include: {
            department: {
              select: { id: true, code: true, campusId: true },
            },
          },
        },
      },
    });

    const superAdmins = await this.prisma.user.findMany({
      where: { role: UserRole.SUPER_ADMIN, isActive: true },
      select: { id: true },
    });
    const superAdminIds = superAdmins.map((u) => u.id);
    const systemActorId = triggeredByUserId ?? superAdminIds[0];

    let escalatedCount = 0;
    for (const cap of overdueMajorCaps) {
      const campusAdmins = await this.prisma.user.findMany({
        where: {
          role: UserRole.CAMPUS_ADMIN,
          campusId: cap.observation.department.campusId,
          isActive: true,
        },
        select: { id: true },
      });
      const recipientIds = Array.from(
        new Set([...superAdminIds, ...campusAdmins.map((u) => u.id)]),
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.correctiveActionPlan.update({
          where: { id: cap.id },
          data: { escalatedAt: now },
        });

        if (systemActorId) {
          await this.auditLogService.log(
            {
              actorId: systemActorId,
              action: 'CAP_AUTO_ESCALATED',
              entityType: 'Observation',
              entityId: cap.observation.id,
              metadata: {
                capId: cap.id,
                departmentCode: cap.observation.department.code,
                targetDate: cap.targetDate.toISOString(),
              },
            },
            tx,
          );
        }
      });

      await this.notifyMany(
        recipientIds.map((userId) => ({
          userId,
          type: NotificationType.CAP_OVERDUE_ESCALATED,
          title: `Major NC Overdue Escalated (${cap.observation.department.code})`,
          message: `"${cap.observation.title}" is overdue by 7+ days (target ${cap.targetDate.toISOString().slice(0, 10)}) and has been escalated.`,
          entityType: 'Observation',
          entityId: cap.observation.id,
        })),
      );
      escalatedCount++;
    }

    return { dueSoonCount, escalatedCount };
  }
}
