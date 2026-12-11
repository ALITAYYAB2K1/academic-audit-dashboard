import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import {
  CapStatus,
  ObservationSeverity,
  ObservationStatus,
  UserRole,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isCapOverdue } from './observation-rules.util';
import { ObservationsService } from './observations.service';

describe('ObservationsService & observation-rules', () => {
  let service: ObservationsService;

  const mockTx = {
    correctiveActionPlan: {
      create: jest.fn(),
      update: jest.fn(),
    },
    observation: {
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockPrisma = {
    observation: {
      findUnique: jest.fn(),
    },
    auditAssignment: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(async (cb: (tx: typeof mockTx) => unknown) =>
      cb(mockTx),
    ),
  };

  const mockAuditLog = {
    log: jest.fn(),
  };

  const focalUser: RequestUser = {
    userId: 'focal-1',
    email: 'focal.cs@bu-qa.edu.pk',
    role: UserRole.DEPT_FOCAL_PERSON,
    campusId: 'campus-e8',
    departmentId: 'dept-cs',
    fullName: 'CS Focal',
  };

  const auditorUser: RequestUser = {
    userId: 'auditor-1',
    email: 'auditor@bu-qa.edu.pk',
    role: UserRole.AUDITOR,
    campusId: 'campus-e8',
    departmentId: null,
    fullName: 'Lead Auditor',
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ObservationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditLogService, useValue: mockAuditLog },
      ],
    }).compile();

    service = module.get<ObservationsService>(ObservationsService);
  });

  describe('valid CAP & verification state transitions', () => {
    it('transitions OPEN -> CAP_SUBMITTED on first CAP submission', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-1',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        status: ObservationStatus.OPEN,
        cap: null,
      });

      const createdCap = {
        id: 'cap-1',
        revisionCount: 1,
        responsiblePerson: 'HoD CS',
        targetDate: new Date('2026-12-25T00:00:00Z'),
        status: CapStatus.SUBMITTED,
      };
      mockTx.correctiveActionPlan.create.mockResolvedValue(createdCap);
      mockTx.observation.update.mockResolvedValue({
        id: 'obs-1',
        status: ObservationStatus.CAP_SUBMITTED,
        cap: createdCap,
      });

      const result = await service.submitCap(
        'obs-1',
        {
          rootCause: 'Missing reminder',
          correctiveAction: 'Add checklist',
          responsiblePerson: 'HoD CS',
          targetDate: '2026-12-25T00:00:00Z',
        },
        focalUser,
      );

      expect(result.status).toBe(ObservationStatus.CAP_SUBMITTED);
      expect(mockTx.correctiveActionPlan.create).toHaveBeenCalledTimes(1);
      expect(mockAuditLog.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CAP_SUBMITTED',
          entityType: 'Observation',
          entityId: 'obs-1',
        }),
        mockTx,
      );
    });

    it('transitions CAP_SUBMITTED -> VERIFIED_CLOSED on CLOSE decision', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-1',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        status: ObservationStatus.CAP_SUBMITTED,
        cap: { id: 'cap-1', targetDate: new Date('2026-12-25T00:00:00Z') },
      });
      mockPrisma.auditAssignment.findUnique.mockResolvedValue({ id: 'assign-1' });
      mockTx.observation.update.mockResolvedValue({
        id: 'obs-1',
        status: ObservationStatus.VERIFIED_CLOSED,
        closedAt: new Date(),
        cap: { id: 'cap-1', status: CapStatus.APPROVED },
      });

      const result = await service.verifyCap(
        'obs-1',
        { decision: 'CLOSE', remarks: 'Verified in folder' },
        auditorUser,
      );

      expect(result.status).toBe(ObservationStatus.VERIFIED_CLOSED);
      expect(result.isOverdue).toBe(false);
      expect(mockTx.correctiveActionPlan.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: CapStatus.APPROVED }),
        }),
      );
      expect(mockAuditLog.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'OBSERVATION_CLOSED' }),
        mockTx,
      );
    });

    it('transitions CAP_SUBMITTED -> REOPENED -> CAP_SUBMITTED incrementing revisionCount', async () => {
      // Step 1: Reopen
      mockPrisma.observation.findUnique.mockResolvedValueOnce({
        id: 'obs-1',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        status: ObservationStatus.CAP_SUBMITTED,
        cap: { id: 'cap-1', targetDate: new Date('2026-12-25T00:00:00Z') },
      });
      mockPrisma.auditAssignment.findUnique.mockResolvedValueOnce({
        id: 'assign-1',
      });
      mockTx.observation.update.mockResolvedValueOnce({
        id: 'obs-1',
        status: ObservationStatus.REOPENED,
        closedAt: null,
        cap: {
          id: 'cap-1',
          status: CapStatus.REJECTED,
          targetDate: new Date('2026-12-25T00:00:00Z'),
        },
      });

      const reopened = await service.verifyCap(
        'obs-1',
        { decision: 'REOPEN', remarks: 'Missing HoD signature' },
        auditorUser,
      );
      expect(reopened.status).toBe(ObservationStatus.REOPENED);

      // Step 2: Resubmit CAP on REOPENED observation
      mockPrisma.observation.findUnique.mockResolvedValueOnce({
        id: 'obs-1',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        status: ObservationStatus.REOPENED,
        cap: { id: 'cap-1', revisionCount: 1 },
      });
      const revisedCap = {
        id: 'cap-1',
        revisionCount: 2,
        responsiblePerson: 'HoD CS',
        targetDate: new Date('2026-12-28T00:00:00Z'),
        status: CapStatus.SUBMITTED,
      };
      mockTx.correctiveActionPlan.update.mockResolvedValueOnce(revisedCap);
      mockTx.observation.update.mockResolvedValueOnce({
        id: 'obs-1',
        status: ObservationStatus.CAP_SUBMITTED,
        cap: revisedCap,
      });

      const resubmitted = await service.submitCap(
        'obs-1',
        {
          rootCause: 'Updated root cause',
          correctiveAction: 'Added HoD signature',
          responsiblePerson: 'HoD CS',
          targetDate: '2026-12-28T00:00:00Z',
        },
        focalUser,
      );

      expect(resubmitted.status).toBe(ObservationStatus.CAP_SUBMITTED);
      expect(mockTx.correctiveActionPlan.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            revisionCount: { increment: 1 },
            status: CapStatus.SUBMITTED,
          }),
        }),
      );
    });
  });

  describe('invalid state transitions', () => {
    it('throws BadRequestException when submitting CAP on VERIFIED_CLOSED observation', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-1',
        departmentId: 'dept-cs',
        status: ObservationStatus.VERIFIED_CLOSED,
        cap: { id: 'cap-1' },
      });

      await expect(
        service.submitCap(
          'obs-1',
          {
            rootCause: 'x',
            correctiveAction: 'y',
            responsiblePerson: 'z',
            targetDate: '2026-12-25T00:00:00Z',
          },
          focalUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when verifying an OPEN observation', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-1',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        status: ObservationStatus.OPEN,
        cap: null,
      });
      mockPrisma.auditAssignment.findUnique.mockResolvedValue({ id: 'assign-1' });

      await expect(
        service.verifyCap('obs-1', { decision: 'CLOSE' }, auditorUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when reopening without remarks', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-1',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        severity: ObservationSeverity.MINOR_NC,
        status: ObservationStatus.CAP_SUBMITTED,
        cap: { id: 'cap-1', targetDate: new Date('2026-12-25T00:00:00Z'), _count: { evidences: 0 } },
      });
      mockPrisma.auditAssignment.findUnique.mockResolvedValue({ id: 'assign-1' });

      await expect(
        service.verifyCap(
          'obs-1',
          { decision: 'REOPEN', remarks: '   ' },
          auditorUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when closing a MAJOR_NC with 0 CapEvidence files attached', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-major',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        severity: ObservationSeverity.MAJOR_NC,
        status: ObservationStatus.CAP_SUBMITTED,
        cap: {
          id: 'cap-major',
          targetDate: new Date('2026-12-25T00:00:00Z'),
          _count: { evidences: 0 },
        },
      });
      mockPrisma.auditAssignment.findUnique.mockResolvedValue({ id: 'assign-1' });

      await expect(
        service.verifyCap(
          'obs-major',
          { decision: 'CLOSE', remarks: 'Trying to close without proof' },
          auditorUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows closing a MAJOR_NC when >= 1 CapEvidence file is attached', async () => {
      mockPrisma.observation.findUnique.mockResolvedValue({
        id: 'obs-major',
        cycleId: 'cycle-1',
        departmentId: 'dept-cs',
        severity: ObservationSeverity.MAJOR_NC,
        status: ObservationStatus.CAP_SUBMITTED,
        cap: {
          id: 'cap-major',
          targetDate: new Date('2026-12-25T00:00:00Z'),
          _count: { evidences: 1 },
        },
      });
      mockPrisma.auditAssignment.findUnique.mockResolvedValue({ id: 'assign-1' });
      mockTx.observation.update.mockResolvedValue({
        id: 'obs-major',
        status: ObservationStatus.VERIFIED_CLOSED,
        closedAt: new Date(),
        cap: { id: 'cap-major', status: CapStatus.APPROVED, escalatedAt: null },
      });

      const result = await service.verifyCap(
        'obs-major',
        { decision: 'CLOSE', remarks: 'Proof verified' },
        auditorUser,
      );
      expect(result.status).toBe(ObservationStatus.VERIFIED_CLOSED);
    });

    it('allows closing MINOR_NC and OFI without CapEvidence files', async () => {
      for (const severity of [ObservationSeverity.MINOR_NC, ObservationSeverity.OFI]) {
        mockPrisma.observation.findUnique.mockResolvedValueOnce({
          id: `obs-${severity}`,
          cycleId: 'cycle-1',
          departmentId: 'dept-cs',
          severity,
          status: ObservationStatus.CAP_SUBMITTED,
          cap: {
            id: `cap-${severity}`,
            targetDate: new Date('2026-12-25T00:00:00Z'),
            _count: { evidences: 0 },
          },
        });
        mockPrisma.auditAssignment.findUnique.mockResolvedValueOnce({ id: 'assign-1' });
        mockTx.observation.update.mockResolvedValueOnce({
          id: `obs-${severity}`,
          status: ObservationStatus.VERIFIED_CLOSED,
          closedAt: new Date(),
          cap: { id: `cap-${severity}`, status: CapStatus.APPROVED },
        });

        const res = await service.verifyCap(
          `obs-${severity}`,
          { decision: 'CLOSE', remarks: 'Verified' },
          auditorUser,
        );
        expect(res.status).toBe(ObservationStatus.VERIFIED_CLOSED);
      }
    });
  });

  describe('isCapOverdue boundary dates', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    const yesterday = new Date('2026-12-10T12:00:00Z');
    const tomorrow = new Date('2026-12-12T12:00:00Z');

    it('returns true when targetDate is yesterday and observation is not closed', () => {
      expect(
        isCapOverdue({ targetDate: yesterday }, ObservationStatus.CAP_SUBMITTED, now),
      ).toBe(true);
    });

    it('returns false when targetDate is tomorrow', () => {
      expect(
        isCapOverdue({ targetDate: tomorrow }, ObservationStatus.CAP_SUBMITTED, now),
      ).toBe(false);
    });

    it('returns false when targetDate is yesterday but observation is VERIFIED_CLOSED', () => {
      expect(
        isCapOverdue(
          { targetDate: yesterday },
          ObservationStatus.VERIFIED_CLOSED,
          now,
        ),
      ).toBe(false);
    });

    it('returns false when cap is null', () => {
      expect(isCapOverdue(null, ObservationStatus.OPEN, now)).toBe(false);
    });
  });
});
