import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { RequestUser } from '../common/interfaces/request-user.interface';
import {
  ObservationStatus,
  RatingSource,
  RatingValue,
  UserRole,
} from '../generated/prisma/client';
import { isCapOverdue } from '../observations/observation-rules.util';
import { PrismaService } from '../prisma/prisma.service';
import { calculateCompliance } from '../ratings/compliance.util';

function escapeCsvField(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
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

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private async loadCycleReportData(cycleId: string, user: RequestUser) {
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
    if (user.role === UserRole.AUDITOR) {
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

    const deptWhere =
      scopedDepartmentIds !== undefined
        ? { id: { in: scopedDepartmentIds } }
        : undefined;
    const deptIdWhere =
      scopedDepartmentIds !== undefined
        ? { departmentId: { in: scopedDepartmentIds } }
        : {};

    const [departments, ratings, observations] = await Promise.all([
      this.prisma.department.findMany({
        where: deptWhere,
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.criterionRating.findMany({
        where: {
          cycleId,
          source: RatingSource.AUDITOR_RATING,
          ...deptIdWhere,
        },
        select: { departmentId: true, rating: true },
      }),
      this.prisma.observation.findMany({
        where: { cycleId, ...deptIdWhere },
        orderBy: [{ department: { code: 'asc' } }, { createdAt: 'desc' }],
        include: {
          department: { select: { id: true, code: true, name: true } },
          program: { select: { id: true, code: true, name: true } },
          criterion: { select: { code: true, title: true } },
          cap: {
            select: {
              responsiblePerson: true,
              targetDate: true,
              status: true,
              revisionCount: true,
            },
          },
        },
      }),
    ]);

    return { cycle, departments, ratings, observations };
  }

  async generateCyclePdf(
    cycleId: string,
    user: RequestUser,
  ): Promise<StreamableFile> {
    const { cycle, departments, ratings, observations } =
      await this.loadCycleReportData(cycleId, user);
    const now = new Date();
    const overall = calculateCompliance(ratings.map((r) => r.rating));

    const ratingsByDept = new Map<string, RatingValue[]>();
    for (const r of ratings) {
      const list = ratingsByDept.get(r.departmentId) ?? [];
      list.push(r.rating);
      ratingsByDept.set(r.departmentId, list);
    }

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

    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    // Header
    doc
      .fontSize(16)
      .font('Helvetica-Bold')
      .text('BU Quality Directorate — Academic Mock Audit Summary Report', {
        align: 'center',
      });
    doc.moveDown(0.5);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#555555')
      .text(`Generated on: ${now.toISOString().slice(0, 19).replace('T', ' ')} UTC`, {
        align: 'center',
      });
    doc.fillColor('#000000');
    doc.moveDown(1);

    // Cycle Metadata
    doc.fontSize(12).font('Helvetica-Bold').text('Audit Cycle Details');
    doc.moveDown(0.3);
    doc.fontSize(10).font('Helvetica');
    doc.text(`Title: ${cycle.title}`);
    doc.text(`Academic Term: ${cycle.academicTerm}`);
    doc.text(
      `Period: ${formatDate(cycle.startDate)} to ${formatDate(cycle.endDate)}`,
    );
    doc.text(`Status: ${cycle.status}`);
    doc.text(`Total Checklist Criteria: ${cycle._count.criteria}`);
    doc.moveDown(0.8);

    // Overall Compliance Summary
    doc.fontSize(12).font('Helvetica-Bold').text('Overall Compliance Summary');
    doc.moveDown(0.3);
    doc.fontSize(10).font('Helvetica');
    doc.text(`Overall Compliance Score: ${overall.compliancePercent.toFixed(2)}%`);
    doc.text(
      `Ratings Breakdown: ${overall.compliantCount} Compliant, ${overall.partiallyCompliantCount} Partially Compliant, ${overall.nonCompliantCount} Non-Compliant, ${overall.naCount} N/A (${overall.totalRated} total rated)`,
    );
    doc.text(
      `Observations: ${observations.length} Total | ${openCount} Open/In-Progress | ${closedCount} Verified Closed | ${overdueCount} Overdue CAPs`,
    );
    doc.moveDown(1);

    // Per-Department Compliance Table
    doc.fontSize(12).font('Helvetica-Bold').text('Per-Department Compliance');
    doc.moveDown(0.4);

    const tableTop = doc.y;
    const colX = {
      code: 50,
      name: 95,
      compliance: 295,
      rated: 365,
      open: 430,
      overdue: 490,
    };

    doc.fontSize(9).font('Helvetica-Bold');
    doc.text('Code', colX.code, tableTop);
    doc.text('Department', colX.name, tableTop);
    doc.text('Compliance', colX.compliance, tableTop);
    doc.text('Rated', colX.rated, tableTop);
    doc.text('Open Obs', colX.open, tableTop);
    doc.text('Overdue', colX.overdue, tableTop);

    doc
      .moveTo(50, tableTop + 14)
      .lineTo(545, tableTop + 14)
      .stroke();

    let rowY = tableTop + 20;
    doc.font('Helvetica').fontSize(9);

    if (departments.length === 0) {
      doc.text('No departments in scope for this cycle.', 50, rowY);
      rowY += 18;
    } else {
      for (const dept of departments) {
        if (rowY > 740) {
          doc.addPage();
          rowY = 50;
        }
        const stats = calculateCompliance(ratingsByDept.get(dept.id) ?? []);
        const deptOpen = openObsByDept.get(dept.id) ?? 0;
        const deptOverdue = overdueByDept.get(dept.id) ?? 0;

        doc.text(dept.code, colX.code, rowY, { width: 40 });
        doc.text(dept.name, colX.name, rowY, { width: 195 });
        doc.text(`${stats.compliancePercent.toFixed(2)}%`, colX.compliance, rowY, {
          width: 65,
        });
        doc.text(
          `${stats.totalRated}/${cycle._count.criteria}`,
          colX.rated,
          rowY,
          { width: 60 },
        );
        doc.text(String(deptOpen), colX.open, rowY, { width: 50 });
        doc.text(String(deptOverdue), colX.overdue, rowY, { width: 50 });
        rowY += 18;
      }
    }

    doc.x = 50;
    doc.y = rowY + 12;

    // Observations & CAP Register
    if (doc.y > 700) {
      doc.addPage();
    }
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Observations & Corrective Action Plan (CAP) Register');
    doc.moveDown(0.4);

    if (observations.length === 0) {
      doc
        .fontSize(10)
        .font('Helvetica')
        .text('No observations recorded for this cycle.');
    } else {
      for (let i = 0; i < observations.length; i++) {
        const obs = observations[i];
        const overdue = isCapOverdue(obs.cap, obs.status, now);

        if (doc.y > 720) {
          doc.addPage();
        }

        const overdueBadge = overdue ? ' [OVERDUE]' : '';
        doc
          .fontSize(10)
          .font('Helvetica-Bold')
          .fillColor(overdue ? '#b91c1c' : '#000000')
          .text(
            `${i + 1}. [${obs.department.code} | ${obs.criterion.code}] ${obs.title} (${obs.severity})${overdueBadge}`,
          );
        doc.fillColor('#000000').fontSize(9).font('Helvetica');
        doc.text(
          `Status: ${obs.status} | CAP Status: ${obs.cap?.status ?? 'PENDING'} | Revisions: ${obs.cap?.revisionCount ?? 0}`,
        );
        if (obs.cap) {
          doc.text(
            `Responsible: ${obs.cap.responsiblePerson} | Target Date: ${formatDate(obs.cap.targetDate)}`,
          );
        }
        doc.moveDown(0.5);
      }
    }

    doc.end();

    const slug = sanitizeFileSlug(cycle.academicTerm);
    return new StreamableFile(doc, {
      type: 'application/pdf',
      disposition: `attachment; filename="audit-summary-${slug}.pdf"`,
    });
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
      'Department',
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
        `${obs.department.code} - ${obs.department.name}`,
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

    const csvContent = lines.join('\r\n') + '\r\n';
    const buffer = Buffer.from(csvContent, 'utf-8');
    const slug = sanitizeFileSlug(cycle.academicTerm);

    return new StreamableFile(buffer, {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="audit-observations-${slug}.csv"`,
    });
  }
}
