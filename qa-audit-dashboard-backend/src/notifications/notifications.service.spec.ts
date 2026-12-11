import { Test, TestingModule } from '@nestjs/testing';
import { AuditLogService } from '../common/services/audit-log.service';
import {
  NotificationType,
  ObservationSeverity,
  UserRole,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService (daily escalation scan)', () => {
  let service: NotificationsService;

  const mockTx = {
    correctiveActionPlan: {
      update: jest.fn(),
    },
  };

  const mockPrisma = {
    correctiveActionPlan: {
      findMany: jest.fn(),
    },
    notification: {
      findFirst: jest.fn(),
      createMany: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(async (cb: (tx: typeof mockTx) => unknown) =>
      cb(mockTx),
    ),
  };

  const mockAuditLog = {
    log: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditLogService, useValue: mockAuditLog },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('sends CAP_DUE_SOON for CAPs due within 3 days and escalates MAJOR_NC CAPs overdue >= 7 days without double-escalating', async () => {
    const now = new Date('2026-12-11T08:00:00Z');
    const dueIn2Days = new Date('2026-12-13T08:00:00Z');
    const overdue9Days = new Date('2026-12-02T08:00:00Z');

    // First findMany: dueSoonCaps; Second findMany: overdueMajorCaps (escalatedAt: null)
    mockPrisma.correctiveActionPlan.findMany
      .mockResolvedValueOnce([
        {
          id: 'cap-due-soon',
          targetDate: dueIn2Days,
          observation: {
            id: 'obs-due',
            title: 'Course folder reminder',
            departmentId: 'dept-cs',
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'cap-overdue',
          targetDate: overdue9Days,
          observation: {
            id: 'obs-major',
            title: 'Missing moderation forms',
            severity: ObservationSeverity.MAJOR_NC,
            department: {
              id: 'dept-cs',
              code: 'CS',
              campusId: 'campus-e8',
            },
          },
        },
      ]);

    // No existing CAP_DUE_SOON sent today
    mockPrisma.notification.findFirst.mockResolvedValueOnce(null);

    // user.findMany calls:
    // 1) department focal persons for dueSoonCaps
    // 2) super admins for escalation
    // 3) campus admins for campus-e8
    mockPrisma.user.findMany
      .mockResolvedValueOnce([{ id: 'focal-cs-1' }])
      .mockResolvedValueOnce([{ id: 'super-admin-1' }])
      .mockResolvedValueOnce([{ id: 'campus-admin-e8' }]);

    const firstRun = await service.runDailyEscalationScan(now, 'super-admin-1');

    expect(firstRun).toEqual({ dueSoonCount: 1, escalatedCount: 1 });
    expect(mockTx.correctiveActionPlan.update).toHaveBeenCalledWith({
      where: { id: 'cap-overdue' },
      data: { escalatedAt: now },
    });
    expect(mockAuditLog.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CAP_AUTO_ESCALATED',
        entityType: 'Observation',
        entityId: 'obs-major',
      }),
      mockTx,
    );
    expect(mockPrisma.notification.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          userId: 'focal-cs-1',
          type: NotificationType.CAP_DUE_SOON,
        }),
      ]),
    });
    expect(mockPrisma.notification.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          userId: 'super-admin-1',
          type: NotificationType.CAP_OVERDUE_ESCALATED,
        }),
        expect.objectContaining({
          userId: 'campus-admin-e8',
          type: NotificationType.CAP_OVERDUE_ESCALATED,
        }),
      ]),
    });

    // Second run same day: CAP_DUE_SOON already sent today, and overdueMajorCaps returns [] because escalatedAt is set
    jest.clearAllMocks();
    mockPrisma.correctiveActionPlan.findMany
      .mockResolvedValueOnce([
        {
          id: 'cap-due-soon',
          targetDate: dueIn2Days,
          observation: {
            id: 'obs-due',
            title: 'Course folder reminder',
            departmentId: 'dept-cs',
          },
        },
      ])
      .mockResolvedValueOnce([]);
    mockPrisma.notification.findFirst.mockResolvedValueOnce({ id: 'existing-notif' });
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: 'super-admin-1', role: UserRole.SUPER_ADMIN },
    ]);

    const secondRun = await service.runDailyEscalationScan(now, 'super-admin-1');
    expect(secondRun).toEqual({ dueSoonCount: 0, escalatedCount: 0 });
    expect(mockPrisma.notification.createMany).not.toHaveBeenCalled();
  });
});
