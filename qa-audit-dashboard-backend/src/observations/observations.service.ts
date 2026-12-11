import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { FileSecurityService } from '../common/services/file-security.service';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_SIZE_BYTES,
} from '../evidence/evidence.service';
import {
  CapStatus,
  CycleStatus,
  ObservationSeverity,
  ObservationStatus,
  Prisma,
  UserRole,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateObservationDto } from './dto/create-observation.dto';
import { ListObservationsQueryDto } from './dto/list-observations-query.dto';
import { SubmitCapDto } from './dto/submit-cap.dto';
import { UploadCapEvidenceDto } from './dto/upload-cap-evidence.dto';
import { VerifyCapDto } from './dto/verify-cap.dto';
import {
  canSubmitCap,
  canVerifyCap,
  isCapOverdue,
} from './observation-rules.util';

@Injectable()
export class ObservationsService {
  private readonly uploadDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
    @Optional() private readonly fileSecurity?: FileSecurityService,
  ) {
    this.uploadDir = path.resolve(
      this.configService?.get<string>('UPLOAD_DIR') ??
        process.env.UPLOAD_DIR ??
        './uploads',
    );
  }

  private safeUnlink(filePath: string | undefined): void {
    if (!filePath) return;
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  private resolveSafeFilePath(storedName: string): string {
    if (this.fileSecurity) {
      return this.fileSecurity.safeResolvePath(this.uploadDir, storedName);
    }
    return path.join(this.uploadDir, path.basename(storedName));
  }

  async create(dto: CreateObservationDto, user: RequestUser) {
    const [cycle, criterion, assignment] = await Promise.all([
      this.prisma.auditCycle.findUnique({
        where: { id: dto.cycleId },
        select: { id: true, status: true },
      }),
      this.prisma.criterion.findFirst({
        where: { id: dto.criterionId, cycleId: dto.cycleId },
        select: { id: true, code: true },
      }),
      this.prisma.auditAssignment.findUnique({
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
        'Observations can only be created while the audit cycle is ACTIVE',
      );
    }

    if (!assignment) {
      throw new ForbiddenException(
        'You are not assigned as an auditor for this department in this cycle',
      );
    }

    if (!criterion) {
      throw new BadRequestException(
        'Specified criterion does not belong to the target audit cycle',
      );
    }

    if (dto.programId) {
      const program = await this.prisma.program.findFirst({
        where: { id: dto.programId, departmentId: dto.departmentId },
        select: { id: true },
      });
      if (!program) {
        throw new BadRequestException(
          'Specified program does not belong to the target department',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const observation = await tx.observation.create({
        data: {
          cycleId: dto.cycleId,
          departmentId: dto.departmentId,
          programId: dto.programId ?? null,
          criterionId: dto.criterionId,
          auditorId: user.userId,
          severity: dto.severity,
          title: dto.title.trim(),
          description: dto.description.trim(),
          status: ObservationStatus.OPEN,
        },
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
          program: { select: { id: true, code: true, name: true, level: true } },
          criterion: { select: { id: true, code: true, title: true } },
          auditor: { select: { id: true, fullName: true, email: true } },
          cap: true,
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'OBSERVATION_CREATED',
          entityType: 'Observation',
          entityId: observation.id,
          metadata: {
            cycleId: dto.cycleId,
            departmentId: dto.departmentId,
            criterionId: dto.criterionId,
            criterionCode: criterion.code,
            severity: dto.severity,
            title: observation.title,
          },
        },
        tx,
      );

      return {
        ...observation,
        isOverdue: false,
      };
    }).then((created) => {
      this.eventEmitter?.emit('observation.logged', {
        observationId: created.id,
        cycleId: dto.cycleId,
        departmentId: dto.departmentId,
        criterionCode: criterion.code,
        severity: dto.severity,
        title: created.title,
        auditorName: user.fullName,
      });
      return created;
    });
  }

  async findAll(query: ListObservationsQueryDto, user: RequestUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const now = new Date();

    const andConditions: Prisma.ObservationWhereInput[] = [];

    if (query.cycleId) {
      andConditions.push({ cycleId: query.cycleId });
    }
    if (query.severity) {
      andConditions.push({ severity: query.severity });
    }
    if (query.status) {
      andConditions.push({ status: query.status });
    }
    if (query.programId) {
      andConditions.push({ programId: query.programId });
    }

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId) {
        return {
          items: [],
          meta: { total: 0, page, limit, totalPages: 0 },
        };
      }
      if (query.departmentId && query.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only view observations for your own department',
        );
      }
      andConditions.push({ departmentId: user.departmentId });
    } else if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: {
          auditorId: user.userId,
          ...(query.cycleId ? { cycleId: query.cycleId } : {}),
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        },
        select: { cycleId: true, departmentId: true },
      });

      if (assignments.length === 0) {
        return {
          items: [],
          meta: { total: 0, page, limit, totalPages: 0 },
        };
      }

      andConditions.push({
        OR: assignments.map((a) => ({
          cycleId: a.cycleId,
          departmentId: a.departmentId,
        })),
      });
    } else if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId) {
        return {
          items: [],
          meta: { total: 0, page, limit, totalPages: 0 },
        };
      }
      if (query.campusId && query.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only view observations belonging to their own campus',
        );
      }
      if (query.departmentId) {
        const dept = await this.prisma.department.findUnique({
          where: { id: query.departmentId },
          select: { campusId: true },
        });
        if (!dept || dept.campusId !== user.campusId) {
          throw new ForbiddenException(
            'Campus Admin can only view observations for departments in their own campus',
          );
        }
        andConditions.push({ departmentId: query.departmentId });
      } else {
        andConditions.push({ department: { campusId: user.campusId } });
      }
    } else {
      if (query.campusId) {
        andConditions.push({ department: { campusId: query.campusId } });
      }
      if (query.departmentId) {
        andConditions.push({ departmentId: query.departmentId });
      }
    }

    if (query.overdueOnly) {
      andConditions.push({
        status: { not: ObservationStatus.VERIFIED_CLOSED },
        cap: {
          is: {
            targetDate: { lt: now },
          },
        },
      });
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { criterion: { code: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }

    const where: Prisma.ObservationWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const [total, records] = await Promise.all([
      this.prisma.observation.count({ where }),
      this.prisma.observation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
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
          program: {
            select: { id: true, code: true, name: true, level: true },
          },
          criterion: {
            select: { id: true, code: true, category: true, title: true },
          },
          auditor: { select: { id: true, fullName: true, email: true } },
          cap: true,
        },
      }),
    ]);

    const items = records.map((obs) => ({
      ...obs,
      isOverdue: isCapOverdue(obs.cap, obs.status, now),
    }));

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, user: RequestUser) {
    const observation = await this.prisma.observation.findUnique({
      where: { id },
      include: {
        cycle: {
          select: {
            id: true,
            title: true,
            academicTerm: true,
            status: true,
          },
        },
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
        program: {
          select: {
            id: true,
            code: true,
            name: true,
            level: true,
            accreditationBody: true,
          },
        },
        criterion: {
          select: {
            id: true,
            code: true,
            category: true,
            title: true,
            description: true,
          },
        },
        auditor: {
          select: { id: true, fullName: true, email: true },
        },
        cap: {
          include: {
            submittedBy: {
              select: { id: true, fullName: true, email: true },
            },
            verifiedBy: {
              select: { id: true, fullName: true, email: true },
            },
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
    });

    if (!observation) {
      throw new NotFoundException(`Observation with ID "${id}" not found`);
    }

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (
        !user.campusId ||
        observation.department.campusId !== user.campusId
      ) {
        throw new ForbiddenException(
          'Campus Admin can only access observations belonging to their own campus',
        );
      }
    } else if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (
        !user.departmentId ||
        observation.departmentId !== user.departmentId
      ) {
        throw new ForbiddenException(
          'You can only access observations belonging to your own department',
        );
      }
    } else if (user.role === UserRole.AUDITOR) {
      const assignment = await this.prisma.auditAssignment.findUnique({
        where: {
          cycleId_departmentId_auditorId: {
            cycleId: observation.cycleId,
            departmentId: observation.departmentId,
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

    const auditLogs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'Observation',
        entityId: id,
      },
      orderBy: { createdAt: 'asc' },
      include: {
        actor: {
          select: { id: true, fullName: true, email: true, role: true },
        },
      },
    });

    return {
      ...observation,
      isOverdue: isCapOverdue(observation.cap, observation.status),
      auditLogs,
    };
  }

  async submitCap(id: string, dto: SubmitCapDto, user: RequestUser) {
    const observation = await this.prisma.observation.findUnique({
      where: { id },
      include: { cap: true },
    });

    if (!observation) {
      throw new NotFoundException(`Observation with ID "${id}" not found`);
    }

    if (!user.departmentId || observation.departmentId !== user.departmentId) {
      throw new ForbiddenException(
        'You can only submit a CAP for observations belonging to your own department',
      );
    }

    if (!canSubmitCap(observation.status)) {
      throw new BadRequestException(
        `Cannot submit CAP while observation status is ${observation.status}. CAP submission is only allowed when status is OPEN or REOPENED.`,
      );
    }

    const targetDate = new Date(dto.targetDate);

    return this.prisma.$transaction(async (tx) => {
      let cap;
      if (observation.cap) {
        cap = await tx.correctiveActionPlan.update({
          where: { id: observation.cap.id },
          data: {
            submittedById: user.userId,
            rootCause: dto.rootCause.trim(),
            correctiveAction: dto.correctiveAction.trim(),
            responsiblePerson: dto.responsiblePerson.trim(),
            targetDate,
            status: CapStatus.SUBMITTED,
            revisionCount: { increment: 1 },
            verifiedById: null,
            verifiedAt: null,
          },
        });
      } else {
        cap = await tx.correctiveActionPlan.create({
          data: {
            observationId: observation.id,
            submittedById: user.userId,
            rootCause: dto.rootCause.trim(),
            correctiveAction: dto.correctiveAction.trim(),
            responsiblePerson: dto.responsiblePerson.trim(),
            targetDate,
            status: CapStatus.SUBMITTED,
            revisionCount: 1,
          },
        });
      }

      const updatedObservation = await tx.observation.update({
        where: { id: observation.id },
        data: { status: ObservationStatus.CAP_SUBMITTED },
        include: {
          department: { select: { id: true, code: true, name: true } },
          criterion: { select: { id: true, code: true, title: true } },
          auditor: { select: { id: true, fullName: true, email: true } },
          cap: true,
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'CAP_SUBMITTED',
          entityType: 'Observation',
          entityId: observation.id,
          metadata: {
            capId: cap.id,
            revisionCount: cap.revisionCount,
            responsiblePerson: cap.responsiblePerson,
            targetDate: cap.targetDate.toISOString(),
          },
        },
        tx,
      );

      return {
        ...updatedObservation,
        isOverdue: isCapOverdue(
          updatedObservation.cap,
          updatedObservation.status,
        ),
      };
    }).then((result) => {
      this.eventEmitter?.emit('cap.submitted', {
        observationId: observation.id,
        cycleId: observation.cycleId,
        departmentId: observation.departmentId,
        title: observation.title,
        submittedByName: user.fullName,
      });
      return result;
    });
  }

  async uploadCapEvidence(
    observationId: string,
    file: Express.Multer.File | undefined,
    dto: UploadCapEvidenceDto,
    user: RequestUser,
  ) {
    if (!file) {
      throw new BadRequestException('CAP remediation proof file is required');
    }

    try {
      if (file.size > MAX_EVIDENCE_SIZE_BYTES) {
        throw new BadRequestException(
          `File size exceeds maximum limit of ${MAX_EVIDENCE_SIZE_BYTES / (1024 * 1024)} MB`,
        );
      }

      if (!ALLOWED_EVIDENCE_MIME_TYPES.has(file.mimetype)) {
        throw new BadRequestException(
          'Unsupported file type. Allowed types: PDF, PNG, JPEG, DOCX',
        );
      }

      this.fileSecurity?.verifyMagicBytes(file.path, file.mimetype);

      const observation = await this.prisma.observation.findUnique({
        where: { id: observationId },
        include: { cap: true },
      });

      if (!observation) {
        throw new NotFoundException(
          `Observation with ID "${observationId}" not found`,
        );
      }

      if (!user.departmentId || observation.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only upload CAP proof for observations belonging to your own department',
        );
      }

      if (
        !observation.cap ||
        (observation.status !== ObservationStatus.CAP_SUBMITTED &&
          observation.status !== ObservationStatus.REOPENED)
      ) {
        throw new BadRequestException(
          'CAP remediation proof can only be uploaded when a CAP exists and status is CAP_SUBMITTED or REOPENED',
        );
      }

      const capId = observation.cap.id;
      return await this.prisma.$transaction(async (tx) => {
        const capEv = await tx.capEvidence.create({
          data: {
            capId,
            uploadedById: user.userId,
            fileName: path.basename(file.originalname),
            storedName: file.filename,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            notes: dto.notes?.trim() || null,
          },
          include: {
            uploadedBy: { select: { id: true, fullName: true, email: true } },
          },
        });

        await this.auditLogService.log(
          {
            actorId: user.userId,
            action: 'CAP_EVIDENCE_UPLOADED',
            entityType: 'Observation',
            entityId: observationId,
            metadata: {
              capId,
              capEvidenceId: capEv.id,
              fileName: capEv.fileName,
              sizeBytes: capEv.sizeBytes,
            },
          },
          tx,
        );

        this.fileSecurity?.encryptFileInPlace(file.path);

        return capEv;
      });
    } catch (error) {
      this.safeUnlink(file.path);
      throw error;
    }
  }

  async downloadCapEvidence(evidenceId: string, user: RequestUser) {
    const capEv = await this.prisma.capEvidence.findUnique({
      where: { id: evidenceId },
      include: {
        cap: {
          include: {
            observation: {
              include: {
                department: { select: { id: true, campusId: true } },
              },
            },
          },
        },
      },
    });

    if (!capEv) {
      throw new NotFoundException(
        `CAP evidence with ID "${evidenceId}" not found`,
      );
    }

    const obs = capEv.cap.observation;

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId || obs.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only download CAP evidence belonging to your own department',
        );
      }
    } else if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId || obs.department.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only download CAP evidence belonging to their own campus',
        );
      }
    } else if (user.role === UserRole.AUDITOR) {
      const assignment = await this.prisma.auditAssignment.findUnique({
        where: {
          cycleId_departmentId_auditorId: {
            cycleId: obs.cycleId,
            departmentId: obs.departmentId,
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

    const filePath = this.resolveSafeFilePath(capEv.storedName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('CAP evidence file not found on storage');
    }

    const sanitizedName = this.fileSecurity
      ? this.fileSecurity.sanitizeDownloadFilename(capEv.fileName)
      : capEv.fileName.replace(/["\r\n]/g, '_');

    if (this.fileSecurity) {
      const buffer = this.fileSecurity.readDecryptedBuffer(filePath);
      return new StreamableFile(buffer, {
        type: capEv.mimeType,
        disposition: `attachment; filename="${sanitizedName}"`,
      });
    }

    const stream = fs.createReadStream(filePath);

    return new StreamableFile(stream, {
      type: capEv.mimeType,
      disposition: `attachment; filename="${sanitizedName}"`,
    });
  }

  async verifyCap(id: string, dto: VerifyCapDto, user: RequestUser) {
    const observation = await this.prisma.observation.findUnique({
      where: { id },
      include: {
        cap: {
          include: {
            _count: { select: { evidences: true } },
          },
        },
      },
    });

    if (!observation) {
      throw new NotFoundException(`Observation with ID "${id}" not found`);
    }

    const assignment = await this.prisma.auditAssignment.findUnique({
      where: {
        cycleId_departmentId_auditorId: {
          cycleId: observation.cycleId,
          departmentId: observation.departmentId,
          auditorId: user.userId,
        },
      },
      select: { id: true },
    });

    if (!assignment) {
      throw new ForbiddenException(
        'You are not assigned as an auditor for this department in this cycle',
      );
    }

    if (!canVerifyCap(observation.status) || !observation.cap) {
      throw new BadRequestException(
        `Cannot verify CAP while observation status is ${observation.status}. Verification is only allowed when status is CAP_SUBMITTED.`,
      );
    }

    if (dto.decision === 'REOPEN' && !dto.remarks?.trim()) {
      throw new BadRequestException(
        'Verification remarks are required when reopening an observation',
      );
    }

    // Hard QEC Rule: MAJOR_NC cannot be closed without at least 1 remediation proof file
    if (
      dto.decision === 'CLOSE' &&
      observation.severity === ObservationSeverity.MAJOR_NC &&
      (observation.cap._count?.evidences ?? 0) === 0
    ) {
      throw new BadRequestException(
        'Cannot close a Major Non-Conformity without at least one remediation proof file attached to the CAP',
      );
    }

    const now = new Date();
    const trimmedRemarks = dto.remarks?.trim() || null;
    const capId = observation.cap.id;

    return this.prisma.$transaction(async (tx) => {
      if (dto.decision === 'CLOSE') {
        await tx.correctiveActionPlan.update({
          where: { id: capId },
          data: {
            status: CapStatus.APPROVED,
            verificationRemarks: trimmedRemarks,
            verifiedById: user.userId,
            verifiedAt: now,
            escalatedAt: null,
          },
        });

        const updatedObservation = await tx.observation.update({
          where: { id: observation.id },
          data: {
            status: ObservationStatus.VERIFIED_CLOSED,
            closedAt: now,
          },
          include: {
            department: { select: { id: true, code: true, name: true } },
            criterion: { select: { id: true, code: true, title: true } },
            auditor: { select: { id: true, fullName: true, email: true } },
            cap: true,
          },
        });

        await this.auditLogService.log(
          {
            actorId: user.userId,
            action: 'OBSERVATION_CLOSED',
            entityType: 'Observation',
            entityId: observation.id,
            metadata: {
              capId,
              remarks: trimmedRemarks,
            },
          },
          tx,
        );

        return {
          ...updatedObservation,
          isOverdue: false,
        };
      }

      // REOPEN
      await tx.correctiveActionPlan.update({
        where: { id: capId },
        data: {
          status: CapStatus.REJECTED,
          verificationRemarks: trimmedRemarks,
          verifiedById: user.userId,
          verifiedAt: now,
        },
      });

      const updatedObservation = await tx.observation.update({
        where: { id: observation.id },
        data: {
          status: ObservationStatus.REOPENED,
          closedAt: null,
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          criterion: { select: { id: true, code: true, title: true } },
          auditor: { select: { id: true, fullName: true, email: true } },
          cap: true,
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'OBSERVATION_REOPENED',
          entityType: 'Observation',
          entityId: observation.id,
          metadata: {
            capId,
            remarks: trimmedRemarks,
          },
        },
        tx,
      );

      return {
        ...updatedObservation,
        isOverdue: isCapOverdue(
          updatedObservation.cap,
          updatedObservation.status,
          now,
        ),
      };
    }).then((result) => {
      this.eventEmitter?.emit(
        dto.decision === 'CLOSE' ? 'cap.closed' : 'cap.reopened',
        {
          observationId: observation.id,
          cycleId: observation.cycleId,
          departmentId: observation.departmentId,
          title: observation.title,
          remarks: trimmedRemarks,
          auditorName: user.fullName,
        },
      );
      return result;
    });
  }
}
