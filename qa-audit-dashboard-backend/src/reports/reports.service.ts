import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ZipArchive } from 'archiver';
import type { Response } from 'express';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import PDFDocument from 'pdfkit';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { FileSecurityService } from '../common/services/file-security.service';
import {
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

function escapeCsvField(
  value: string | number | boolean | null | undefined,
): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sanitizeFileSlug(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function formatDate(date: Date | null | undefined): string {
  if (!date) return 'N/A';
  return date.toISOString().slice(0, 10);
}

function sha256Buffer(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

@Injectable()
export class ReportsService {
  private readonly uploadDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly fileSecurity: FileSecurityService,
  ) {
    this.uploadDir = path.resolve(
      this.configService.get<string>('UPLOAD_DIR') ?? './uploads',
    );
  }

  private resolveSafeFilePath(storedName: string): string {
    return this.fileSecurity.safeResolvePath(this.uploadDir, storedName);
  }

  private async loadCycleReportData(
    cycleId: string,
    user: RequestUser,
    filterDepartmentId?: string,
  ) {
    const cycle = await this.prisma.auditCycle.findUnique({
      where: { id: cycleId },
      select: {
        id: true,
        title: true,
        academicTerm: true,
        startDate: true,
        endDate: true,
        status: true,
        campusId: true,
        campus: { select: { id: true, code: true, name: true } },
        _count: { select: { criteria: true } },
      },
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
        'Campus Admin cannot generate reports for another campus audit cycle',
      );
    }

    let scopedDepartmentIds: string[] | undefined;
    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      scopedDepartmentIds = user.departmentId ? [user.departmentId] : [];
    } else if (user.role === UserRole.AUDITOR) {
      const assignments = await this.prisma.auditAssignment.findMany({
        where: { cycleId, auditorId: user.userId },
        select: { departmentId: true },
      });
      scopedDepartmentIds = assignments.map((a) => a.departmentId);
    } else if (user.role === UserRole.CAMPUS_ADMIN) {
      const campusDepts = user.campusId
        ? await this.prisma.department.findMany({
            where: { campusId: user.campusId },
            select: { id: true },
          })
        : [];
      scopedDepartmentIds = campusDepts.map((d) => d.id);
    }

    if (filterDepartmentId) {
      if (
        scopedDepartmentIds !== undefined &&
        !scopedDepartmentIds.includes(filterDepartmentId)
      ) {
        throw new ForbiddenException(
          'You do not have access to generate a report for this department',
        );
      }
      scopedDepartmentIds = [filterDepartmentId];
    }

    const deptWhere =
      scopedDepartmentIds !== undefined
        ? { id: { in: scopedDepartmentIds } }
        : undefined;
    const deptIdWhere =
      scopedDepartmentIds !== undefined
        ? { departmentId: { in: scopedDepartmentIds } }
        : {};

    const [departments, allRatings, observations] = await Promise.all([
      this.prisma.department.findMany({
        where: deptWhere,
        orderBy: [{ campus: { code: 'asc' } }, { code: 'asc' }],
        select: {
          id: true,
          code: true,
          name: true,
          campus: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.criterionRating.findMany({
        where: { cycleId, ...deptIdWhere },
        select: {
          departmentId: true,
          rating: true,
          source: true,
          criterion: { select: { weight: true } },
        },
      }),
      this.prisma.observation.findMany({
        where: { cycleId, ...deptIdWhere },
        orderBy: [{ department: { code: 'asc' } }, { createdAt: 'desc' }],
        include: {
          department: {
            select: {
              id: true,
              code: true,
              name: true,
              campus: { select: { code: true, name: true } },
            },
          },
          program: { select: { id: true, code: true, name: true } },
          criterion: { select: { code: true, title: true } },
          cap: {
            select: {
              id: true,
              responsiblePerson: true,
              targetDate: true,
              status: true,
              revisionCount: true,
              escalatedAt: true,
            },
          },
        },
      }),
    ]);

    return { cycle, departments, allRatings, observations };
  }

  private async renderPdfBuffer(
    cycleId: string,
    user: RequestUser,
    filterDepartmentId?: string,
  ): Promise<{ buffer: Buffer; sha256: string; fileSlug: string }> {
    const { cycle, departments, allRatings, observations } =
      await this.loadCycleReportData(cycleId, user, filterDepartmentId);

    const now = new Date();
    const auditorInputs: WeightedRatingInput[] = [];
    const selfInputs: WeightedRatingInput[] = [];
    const ratingsByDept = new Map<string, WeightedRatingInput[]>();

    for (const r of allRatings) {
      const entry: WeightedRatingInput = {
        rating: r.rating,
        weight: r.criterion.weight,
      };
      if (r.source === RatingSource.AUDITOR_RATING) {
        auditorInputs.push(entry);
        const list = ratingsByDept.get(r.departmentId) ?? [];
        list.push(entry);
        ratingsByDept.set(r.departmentId, list);
      } else {
        selfInputs.push(entry);
      }
    }

    const overallAud = calculateCompliance(auditorInputs);
    const overallSelf = calculateCompliance(selfInputs);
    const readinessGap =
      selfInputs.length > 0
        ? Math.round(
            (overallAud.weightedCompliancePercent -
              overallSelf.weightedCompliancePercent) *
              100,
          ) / 100
        : 0;

    const openObsByDept = new Map<string, number>();
    const overdueByDept = new Map<string, number>();
    let openCount = 0;
    let closedCount = 0;
    let overdueCount = 0;

    for (const obs of observations) {
      if (obs.status === ObservationStatus.VERIFIED_CLOSED) {
        closedCount++;
      } else {
        openCount++;
        openObsByDept.set(
          obs.departmentId,
          (openObsByDept.get(obs.departmentId) ?? 0) + 1,
        );
      }
      if (isCapOverdue(obs.cap, obs.status, now)) {
        overdueCount++;
        overdueByDept.set(
          obs.departmentId,
          (overdueByDept.get(obs.departmentId) ?? 0) + 1,
        );
      }
    }

    // Deterministic canonical JSON snapshot for SHA-256 verification digest
    const canonicalSnapshot = JSON.stringify({
      cycleId: cycle.id,
      academicTerm: cycle.academicTerm,
      status: cycle.status,
      overallUnweighted: overallAud.compliancePercent,
      overallWeighted: overallAud.weightedCompliancePercent,
      selfWeighted: overallSelf.weightedCompliancePercent,
      readinessGap,
      departments: departments.map((d) => ({
        campus: d.campus.code,
        code: d.code,
        stats: calculateCompliance(ratingsByDept.get(d.id) ?? []),
      })),
      observations: observations.map((o) => ({
        id: o.id,
        dept: o.department.code,
        program: o.program?.code ?? null,
        criterion: o.criterion.code,
        severity: o.severity,
        status: o.status,
      })),
    });

    const sha256 = sha256Buffer(canonicalSnapshot);

    const campusHeading =
      departments.length === 1
        ? `${departments[0].campus.name} (${departments[0].campus.code}) — ${departments[0].name}`
        : cycle.campus
          ? `${cycle.campus.name} (${cycle.campus.code})`
          : 'Bahria University — Multi-Campus Executive Scope';

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];

    const bufferPromise = new Promise<Buffer>((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    // Header
    doc
      .fontSize(17)
      .font('Helvetica-Bold')
      .fillColor('#0D213D')
      .text('Bahria University Quality Directorate — Mock Audit Report');
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#4F5B6B')
      .text(campusHeading);
    doc.moveDown(0.5);

    doc.fillColor('#182230').fontSize(11).font('Helvetica-Bold').text(cycle.title);
    doc
      .fontSize(9.5)
      .font('Helvetica')
      .text(
        `Term: ${cycle.academicTerm} | Status: ${cycle.status} | Window: ${formatDate(cycle.startDate)} to ${formatDate(cycle.endDate)}`,
      );
    doc.moveDown(0.75);

    // KPI Summary
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Executive Compliance & Readiness Summary');
    doc.moveDown(0.3);
    doc.fontSize(9.5).font('Helvetica');
    doc.text(
      `Weighted Compliance: ${overallAud.weightedCompliancePercent.toFixed(2)}% | Unweighted Compliance: ${overallAud.compliancePercent.toFixed(2)}%`,
    );
    doc.text(
      `Self-Assessed (Weighted): ${overallSelf.weightedCompliancePercent.toFixed(2)}% | Readiness Gap (Auditor - Self): ${readinessGap >= 0 ? '+' : ''}${readinessGap.toFixed(2)}%`,
    );
    doc.text(
      `Observations: ${observations.length} Total (${openCount} Open, ${closedCount} Verified Closed, ${overdueCount} Overdue CAPs)`,
    );
    doc.moveDown(0.75);

    // Department Breakdown
    doc.fontSize(12).font('Helvetica-Bold').text('Department Compliance Ledger');
    doc.moveDown(0.3);

    const colX = {
      campus: 50,
      dept: 110,
      weighted: 300,
      unweighted: 365,
      rated: 430,
      obs: 485,
    };
    const headerY = doc.y;
    doc.fontSize(8.5).font('Helvetica-Bold');
    doc.text('Campus', colX.campus, headerY, { width: 55 });
    doc.text('Department', colX.dept, headerY, { width: 185 });
    doc.text('Weighted', colX.weighted, headerY, { width: 60 });
    doc.text('Unweighted', colX.unweighted, headerY, { width: 60 });
    doc.text('Rated', colX.rated, headerY, { width: 50 });
    doc.text('Open/OD', colX.obs, headerY, { width: 60 });

    let rowY = headerY + 15;
    doc.moveTo(50, rowY - 3).lineTo(545, rowY - 3).stroke('#CFC6B4');
    doc.font('Helvetica').fontSize(8.5);

    for (const dept of departments) {
      if (rowY > 730) {
        doc.addPage();
        rowY = 50;
      }
      const stats = calculateCompliance(ratingsByDept.get(dept.id) ?? []);
      const deptOpen = openObsByDept.get(dept.id) ?? 0;
      const deptOverdue = overdueByDept.get(dept.id) ?? 0;

      doc.text(dept.campus.code, colX.campus, rowY, { width: 55 });
      doc.text(`${dept.code} - ${dept.name}`, colX.dept, rowY, { width: 185 });
      doc.text(`${stats.weightedCompliancePercent.toFixed(1)}%`, colX.weighted, rowY, {
        width: 60,
      });
      doc.text(`${stats.compliancePercent.toFixed(1)}%`, colX.unweighted, rowY, {
        width: 60,
      });
      doc.text(`${stats.totalRated}/${cycle._count.criteria}`, colX.rated, rowY, {
        width: 50,
      });
      doc.text(`${deptOpen} / ${deptOverdue}`, colX.obs, rowY, { width: 60 });
      rowY += 18;
    }

    doc.x = 50;
    doc.y = rowY + 12;

    // Observations Register
    if (doc.y > 680) {
      doc.addPage();
    }
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Observations & Corrective Action Plan (CAP) Register');
    doc.moveDown(0.4);

    if (observations.length === 0) {
      doc
        .fontSize(9.5)
        .font('Helvetica')
        .text('No observations recorded for this scope.');
    } else {
      for (let i = 0; i < observations.length; i++) {
        const obs = observations[i];
        const overdue = isCapOverdue(obs.cap, obs.status, now);

        if (doc.y > 710) {
          doc.addPage();
        }

        const progTag = obs.program ? ` | ${obs.program.code}` : '';
        const overdueBadge = overdue ? ' [OVERDUE]' : '';
        doc
          .fontSize(9.5)
          .font('Helvetica-Bold')
          .fillColor(overdue ? '#A63232' : '#182230')
          .text(
            `${i + 1}. [${obs.department.campus.code}/${obs.department.code}${progTag} | ${obs.criterion.code}] ${obs.title} (${obs.severity})${overdueBadge}`,
          );
        doc.fillColor('#182230').fontSize(8.5).font('Helvetica');
        doc.text(
          `Status: ${obs.status} | CAP: ${obs.cap?.status ?? 'PENDING'} | Revisions: ${obs.cap?.revisionCount ?? 0}${obs.cap ? ` | Responsible: ${obs.cap.responsiblePerson} | Target: ${formatDate(obs.cap.targetDate)}` : ''}`,
        );
        doc.moveDown(0.45);
      }
    }

    // Verification Footer
    if (doc.y > 730) {
      doc.addPage();
    }
    doc.moveDown(0.8);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke('#B8860B');
    doc.moveDown(0.4);
    doc
      .fontSize(8)
      .font('Helvetica-Bold')
      .fillColor('#0D213D')
      .text('CRYPTOGRAPHIC VERIFICATION FINGERPRINT (SHA-256)');
    doc
      .fontSize(7.5)
      .font('Courier')
      .fillColor('#4F5B6B')
      .text(`SHA-256: ${sha256}`);
    doc.text(
      `Generated At: ${now.toISOString()} | Generated By: ${user.fullName} (${user.role})`,
    );

    doc.end();
    const buffer = await bufferPromise;
    return {
      buffer,
      sha256,
      fileSlug: sanitizeFileSlug(cycle.academicTerm),
    };
  }

  async generateCyclePdf(
    cycleId: string,
    user: RequestUser,
  ): Promise<{ streamableFile: StreamableFile; sha256: string }> {
    const { buffer, sha256, fileSlug } = await this.renderPdfBuffer(
      cycleId,
      user,
    );

    return {
      sha256,
      streamableFile: new StreamableFile(buffer, {
        type: 'application/pdf',
        disposition: `attachment; filename="audit-summary-${fileSlug}.pdf"`,
      }),
    };
  }

  async generateCycleCsv(
    cycleId: string,
    user: RequestUser,
  ): Promise<StreamableFile> {
    const { cycle, observations } = await this.loadCycleReportData(
      cycleId,
      user,
    );
    const now = new Date();

    const headers = [
      'Observation ID',
      'Campus',
      'Department',
      'Program',
      'Criterion Code',
      'Severity',
      'Title',
      'Status',
      'Responsible Person',
      'Target Date',
      'Overdue',
      'CAP Status',
      'Revisions',
    ];

    const lines: string[] = [headers.map(escapeCsvField).join(',')];

    for (const obs of observations) {
      const overdue = isCapOverdue(obs.cap, obs.status, now);
      const row = [
        obs.id,
        obs.department.campus.code,
        `${obs.department.code} - ${obs.department.name}`,
        obs.program?.code ?? 'Department-Wide',
        obs.criterion.code,
        obs.severity,
        obs.title,
        obs.status,
        obs.cap?.responsiblePerson ?? '',
        obs.cap ? formatDate(obs.cap.targetDate) : '',
        overdue ? 'YES' : 'NO',
        obs.cap?.status ?? 'PENDING',
        obs.cap?.revisionCount ?? 0,
      ];
      lines.push(row.map(escapeCsvField).join(','));
    }

    const csvContent = lines.join('\r\n');
    const slug = sanitizeFileSlug(cycle.academicTerm);

    return new StreamableFile(Buffer.from(csvContent, 'utf-8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="audit-observations-${slug}.csv"`,
    });
  }

  async streamDepartmentDossierZip(
    cycleId: string,
    departmentId: string,
    user: RequestUser,
    res: Response,
  ): Promise<void> {
    // 1. Validate scope & load cycle/dept metadata
    const [cycle, department] = await Promise.all([
      this.prisma.auditCycle.findUnique({
        where: { id: cycleId },
        select: { id: true, title: true, academicTerm: true, campusId: true },
      }),
      this.prisma.department.findUnique({
        where: { id: departmentId },
        include: {
          campus: { select: { id: true, code: true, name: true } },
        },
      }),
    ]);

    if (!cycle) {
      throw new NotFoundException(`Audit cycle with ID "${cycleId}" not found`);
    }
    if (!department) {
      throw new NotFoundException(
        `Department with ID "${departmentId}" not found`,
      );
    }

    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!user.departmentId || user.departmentId !== departmentId) {
        throw new ForbiddenException(
          'Focal person can only download dossier for their own department',
        );
      }
    } else if (user.role === UserRole.CAMPUS_ADMIN) {
      if (!user.campusId || department.campusId !== user.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only download dossiers for departments in their own campus',
        );
      }
    } else if (user.role === UserRole.AUDITOR) {
      const assignment = await this.prisma.auditAssignment.findUnique({
        where: {
          cycleId_departmentId_auditorId: {
            cycleId,
            departmentId,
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

    // 2. Generate department PDF summary + fetch checklist evidences & CAP proofs
    const [{ buffer: pdfBuffer, sha256: reportSha256 }, evidences, observations] =
      await Promise.all([
        this.renderPdfBuffer(cycleId, user, departmentId),
        this.prisma.evidence.findMany({
          where: { cycleId, departmentId },
          orderBy: [{ criterion: { sortOrder: 'asc' } }, { version: 'desc' }],
          include: {
            criterion: { select: { code: true, category: true } },
          },
        }),
        this.prisma.observation.findMany({
          where: { cycleId, departmentId },
          include: {
            cap: {
              include: {
                evidences: true,
              },
            },
          },
        }),
      ]);

    const fileName = `${sanitizeFileSlug(department.campus.code)}-${sanitizeFileSlug(department.code)}-${sanitizeFileSlug(cycle.academicTerm)}-dossier.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Report-SHA256', reportSha256);

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.pipe(res);

    const manifestFiles: {
      archivePath: string;
      sha256: string | null;
      status: 'INCLUDED' | 'MISSING_ON_DISK';
      note?: string;
    }[] = [];

    // 00_Audit_Summary_Report.pdf
    archive.append(pdfBuffer, { name: '00_Audit_Summary_Report.pdf' });
    manifestFiles.push({
      archivePath: '00_Audit_Summary_Report.pdf',
      sha256: sha256Buffer(pdfBuffer),
      status: 'INCLUDED',
    });

    // 02_Checklist_Evidence/<CR-code>_<sanitized-category>/v<version>_<fileName>
    for (const ev of evidences) {
      const folder = `${sanitizeFileSlug(ev.criterion.code)}_${sanitizeFileSlug(ev.criterion.category)}`;
      const entryName = `02_Checklist_Evidence/${folder}/v${ev.version}_${sanitizeFileSlug(ev.fileName)}`;
      const diskPath = this.resolveSafeFilePath(ev.storedName);

      if (fs.existsSync(diskPath)) {
        const fileBuf = this.fileSecurity.readDecryptedBuffer(diskPath);
        archive.append(fileBuf, { name: entryName });
        manifestFiles.push({
          archivePath: entryName,
          sha256: sha256Buffer(fileBuf),
          status: 'INCLUDED',
        });
      } else {
        manifestFiles.push({
          archivePath: entryName,
          sha256: null,
          status: 'MISSING_ON_DISK',
          note: `Stored file "${ev.storedName}" was not present on disk at packaging time.`,
        });
      }
    }

    // 03_CAP_Closure_Proof/<obsId-short>/<fileName>
    for (const obs of observations) {
      const capEvs = obs.cap?.evidences ?? [];
      const obsShort = obs.id.slice(0, 8);
      for (const capEv of capEvs) {
        const entryName = `03_CAP_Closure_Proof/${obsShort}/${sanitizeFileSlug(capEv.fileName)}`;
        const diskPath = this.resolveSafeFilePath(capEv.storedName);
        if (fs.existsSync(diskPath)) {
          const fileBuf = this.fileSecurity.readDecryptedBuffer(diskPath);
          archive.append(fileBuf, { name: entryName });
          manifestFiles.push({
            archivePath: entryName,
            sha256: sha256Buffer(fileBuf),
            status: 'INCLUDED',
          });
        } else {
          manifestFiles.push({
            archivePath: entryName,
            sha256: null,
            status: 'MISSING_ON_DISK',
            note: `Stored CAP proof "${capEv.storedName}" was not present on disk.`,
          });
        }
      }
    }

    // 01_Manifest_and_Verification.json
    const manifest = {
      generatedAt: new Date().toISOString(),
      generatedBy: {
        id: user.userId,
        fullName: user.fullName,
        role: user.role,
      },
      cycle: {
        id: cycle.id,
        title: cycle.title,
        academicTerm: cycle.academicTerm,
      },
      campus: department.campus,
      department: {
        id: department.id,
        code: department.code,
        name: department.name,
      },
      reportSnapshotSha256: reportSha256,
      files: manifestFiles,
    };

    archive.append(JSON.stringify(manifest, null, 2), {
      name: '01_Manifest_and_Verification.json',
    });

    await archive.finalize();
  }
}
