import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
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
  CycleStatus,
  EvidenceReviewStatus,
  Prisma,
  UserRole,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListEvidenceQueryDto } from './dto/list-evidence-query.dto';
import { ReviewEvidenceDto } from './dto/review-evidence.dto';
import { UploadEvidenceDto } from './dto/upload-evidence.dto';

export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_EVIDENCE_MIME_TYPES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

@Injectable()
export class EvidenceService implements OnModuleInit {
  private readonly uploadDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditLogService: AuditLogService,
    private readonly eventEmitter: EventEmitter2,
    private readonly fileSecurity: FileSecurityService,
  ) {
    this.uploadDir = path.resolve(
      this.configService.get<string>('UPLOAD_DIR') ?? './uploads',
    );
  }

  onModuleInit(): void {
    fs.mkdirSync(this.uploadDir, { recursive: true });
  }

  private safeUnlink(filePath: string | undefined): void {
    if (!filePath) return;
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore unlink errors on cleanup
    }
  }

  private resolveSafeFilePath(storedName: string): string {
    return this.fileSecurity.safeResolvePath(this.uploadDir, storedName);
  }

  async upload(
    file: Express.Multer.File | undefined,
    dto: UploadEvidenceDto,
    user: RequestUser,
  ) {
    if (!file) {
      throw new BadRequestException('Evidence file is required');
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

      this.fileSecurity.verifyMagicBytes(file.path, file.mimetype);

      if (!user.departmentId) {
        throw new ForbiddenException(
          'Focal person account is not linked to any department',
        );
      }

      const [cycle, criterion] = await Promise.all([
        this.prisma.auditCycle.findUnique({
          where: { id: dto.cycleId },
          select: { id: true, status: true },
        }),
        this.prisma.criterion.findFirst({
          where: { id: dto.criterionId, cycleId: dto.cycleId },
          select: { id: true, code: true },
        }),
      ]);

      if (!cycle) {
        throw new NotFoundException(
          `Audit cycle with ID "${dto.cycleId}" not found`,
        );
      }

      if (cycle.status !== CycleStatus.ACTIVE) {
        throw new BadRequestException(
          'Evidence can only be uploaded while the audit cycle is ACTIVE',
        );
      }

      if (!criterion) {
        throw new BadRequestException(
          'Specified criterion does not belong to the target audit cycle',
        );
      }

      const departmentId = user.departmentId;

      if (dto.programId) {
        const program = await this.prisma.program.findFirst({
          where: { id: dto.programId, departmentId },
          select: { id: true },
        });
        if (!program) {
          throw new BadRequestException(
            'Specified program does not belong to your department',
          );
        }
      }

      return await this.prisma.$transaction(async (tx) => {
        const versionAgg = await tx.evidence.aggregate({
          where: {
            cycleId: dto.cycleId,
            departmentId,
            criterionId: dto.criterionId,
            programId: dto.programId ?? null,
          },
          _max: { version: true },
        });
        const nextVersion = (versionAgg._max.version ?? 0) + 1;

        const evidence = await tx.evidence.create({
          data: {
            cycleId: dto.cycleId,
            departmentId,
            programId: dto.programId ?? null,
            criterionId: dto.criterionId,
            uploadedById: user.userId,
            fileName: path.basename(file.originalname),
            storedName: file.filename,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            version: nextVersion,
            notes: dto.notes?.trim() || null,
          },
          include: {
            department: { select: { id: true, code: true, name: true } },
            program: { select: { id: true, code: true, name: true, level: true } },
            criterion: { select: { id: true, code: true, title: true } },
            uploadedBy: { select: { id: true, fullName: true, email: true } },
          },
        });

        await this.auditLogService.log(
          {
            actorId: user.userId,
            action: 'EVIDENCE_UPLOADED',
            entityType: 'Evidence',
            entityId: evidence.id,
            metadata: {
              cycleId: dto.cycleId,
              departmentId,
              criterionId: dto.criterionId,
              criterionCode: criterion.code,
              fileName: evidence.fileName,
              version: nextVersion,
              sizeBytes: evidence.sizeBytes,
            },
          },
          tx,
        );

        this.fileSecurity.encryptFileInPlace(file.path);

        return evidence;
      });
    } catch (error) {
      this.safeUnlink(file.path);
      throw error;
    }
  }

  async findAll(query: ListEvidenceQueryDto, user: RequestUser) {
    const where: Prisma.EvidenceWhereInput = {
      cycleId: query.cycleId,
      ...(query.criterionId ? { criterionId: query.criterionId } : {}),
    };

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId) {
        return [];
      }
      if (query.departmentId && query.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only view evidence for your own department',
        );
      }
      where.departmentId = user.departmentId;
    } else if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: { cycleId: query.cycleId, auditorId: user.userId },
        select: { departmentId: true },
      });
      const assignedDeptIds = assignments.map((a) => a.departmentId);

      if (assignedDeptIds.length === 0) {
        return [];
      }

      if (query.departmentId) {
        if (!assignedDeptIds.includes(query.departmentId)) {
          throw new ForbiddenException(
            'You are not assigned to this department in the selected cycle',
          );
        }
        where.departmentId = query.departmentId;
      } else {
        where.departmentId = { in: assignedDeptIds };
      }
    } else if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId) {
        return [];
      }
      if (query.departmentId) {
        const dept = await this.prisma.department.findUnique({
          where: { id: query.departmentId },
          select: { campusId: true },
        });
        if (!dept || dept.campusId !== user.campusId) {
          throw new ForbiddenException(
            'Campus Admin can only view evidence belonging to their own campus',
          );
        }
        where.departmentId = query.departmentId;
      } else {
        where.department = { campusId: user.campusId };
      }
    } else if (query.departmentId) {
      where.departmentId = query.departmentId;
    }

    return this.prisma.evidence.findMany({
      where,
      orderBy: { uploadedAt: 'desc' },
      include: {
        department: { select: { id: true, code: true, name: true } },
        program: { select: { id: true, code: true, name: true, level: true } },
        criterion: { select: { id: true, code: true, title: true } },
        uploadedBy: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async download(id: string, user: RequestUser) {
    const evidence = await this.prisma.evidence.findUnique({
      where: { id },
      include: {
        department: { select: { campusId: true } },
      },
    });

    if (!evidence) {
      throw new NotFoundException(`Evidence with ID "${id}" not found`);
    }

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId || evidence.department.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only download evidence belonging to their own campus',
        );
      }
    } else if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId || evidence.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only download evidence belonging to your own department',
        );
      }
    } else if (user.role === UserRole.AUDITOR) {
      const assignment = await this.prisma.auditAssignment.findUnique({
        where: {
          cycleId_departmentId_auditorId: {
            cycleId: evidence.cycleId,
            departmentId: evidence.departmentId,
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

    const filePath = this.resolveSafeFilePath(evidence.storedName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Evidence file not found on storage');
    }

    const sanitizedName = this.fileSecurity.sanitizeDownloadFilename(
      evidence.fileName,
    );
    const buffer = this.fileSecurity.readDecryptedBuffer(filePath);

    return new StreamableFile(buffer, {
      type: evidence.mimeType,
      disposition: `attachment; filename="${sanitizedName}"`,
    });
  }

  async remove(id: string, user: RequestUser) {
    const evidence = await this.prisma.evidence.findUnique({
      where: { id },
      include: {
        cycle: { select: { id: true, status: true } },
        department: { select: { campusId: true } },
      },
    });

    if (!evidence) {
      throw new NotFoundException(`Evidence with ID "${id}" not found`);
    }

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId || evidence.department.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only delete evidence belonging to their own campus',
        );
      }
    } else if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId || evidence.departmentId !== user.departmentId) {
        throw new ForbiddenException(
          'You can only delete evidence belonging to your own department',
        );
      }

      if (evidence.cycle.status !== CycleStatus.ACTIVE) {
        throw new BadRequestException(
          'Department focal persons can only delete evidence while the cycle is ACTIVE',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.evidence.delete({ where: { id } });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'EVIDENCE_DELETED',
          entityType: 'Evidence',
          entityId: id,
          metadata: {
            cycleId: evidence.cycleId,
            departmentId: evidence.departmentId,
            criterionId: evidence.criterionId,
            fileName: evidence.fileName,
          },
        },
        tx,
      );
    });

    const filePath = this.resolveSafeFilePath(evidence.storedName);
    this.safeUnlink(filePath);

    return { deleted: true, id };
  }

  async review(id: string, dto: ReviewEvidenceDto, user: RequestUser) {
    const trimmedRemarks = dto.reviewRemarks?.trim() ?? '';
    if (dto.reviewStatus === 'NEEDS_REVISION' && !trimmedRemarks) {
      throw new BadRequestException(
        'reviewRemarks is required when marking evidence as NEEDS_REVISION',
      );
    }

    const evidence = await this.prisma.evidence.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, code: true, campusId: true } },
        criterion: { select: { id: true, code: true } },
      },
    });

    if (!evidence) {
      throw new NotFoundException(`Evidence with ID "${id}" not found`);
    }

    if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId || evidence.department.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only review evidence belonging to their own campus',
        );
      }
    } else if (user.role === UserRole.AUDITOR) {
      const assignment = await this.prisma.auditAssignment.findUnique({
        where: {
          cycleId_departmentId_auditorId: {
            cycleId: evidence.cycleId,
            departmentId: evidence.departmentId,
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
    }

    const reviewEnum =
      dto.reviewStatus === 'ACCEPTED'
        ? EvidenceReviewStatus.ACCEPTED
        : EvidenceReviewStatus.NEEDS_REVISION;

    const updated = await this.prisma.$transaction(async (tx) => {
      const rec = await tx.evidence.update({
        where: { id },
        data: {
          reviewStatus: reviewEnum,
          reviewRemarks: trimmedRemarks || null,
          reviewedById: user.userId,
          reviewedAt: new Date(),
        },
        include: {
          department: { select: { id: true, code: true, name: true } },
          program: { select: { id: true, code: true, name: true, level: true } },
          criterion: { select: { id: true, code: true, title: true } },
          uploadedBy: { select: { id: true, fullName: true, email: true } },
          reviewedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'EVIDENCE_REVIEWED',
          entityType: 'Evidence',
          entityId: id,
          metadata: {
            cycleId: evidence.cycleId,
            departmentId: evidence.departmentId,
            criterionCode: evidence.criterion.code,
            fileName: evidence.fileName,
            reviewStatus: reviewEnum,
            reviewRemarks: trimmedRemarks || null,
          },
        },
        tx,
      );

      return rec;
    });

    this.eventEmitter.emit('evidence.reviewed', {
      evidenceId: updated.id,
      cycleId: evidence.cycleId,
      departmentId: evidence.departmentId,
      criterionCode: evidence.criterion.code,
      fileName: evidence.fileName,
      reviewStatus: reviewEnum,
      reviewRemarks: trimmedRemarks || null,
      reviewerName: user.fullName,
    });

    return updated;
  }
}
