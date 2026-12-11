process.env.NODE_ENV = 'test';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'node:fs';
import * as path from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import {
  CycleStatus,
  ObservationSeverity,
  ObservationStatus,
  RatingValue,
} from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Full 7-Stage Audit Lifecycle (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let adminToken: string;
  let auditorToken: string;
  let focalCsToken: string;

  let auditorUserId: string;
  let csDepartmentId: string;

  let testCycleId: string | undefined;
  let criterion1Id: string;
  let criterion2Id: string;
  let uploadedEvidenceId: string;
  let uploadedStoredName: string | undefined;
  let uploadedCapProofStoredName: string | undefined;
  let observationId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health', 'metrics'] });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (uploadedStoredName) {
      const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? './uploads');
      const filePath = path.join(uploadDir, path.basename(uploadedStoredName));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    if (uploadedCapProofStoredName) {
      const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? './uploads');
      const filePath = path.join(
        uploadDir,
        path.basename(uploadedCapProofStoredName),
      );
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    if (testCycleId) {
      await prisma.auditCycle
        .delete({ where: { id: testCycleId } })
        .catch(() => undefined);
    }

    await app.close();
  });

  it('1. logs in as SUPER_ADMIN, AUDITOR, and DEPT_FOCAL_PERSON (CS)', async () => {
    const adminRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'rector@bu-qa.edu.pk', password: 'Password123!' })
      .expect(200);
    adminToken = adminRes.body.accessToken;
    expect(adminToken).toBeDefined();

    const auditorRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'auditor@bu-qa.edu.pk', password: 'Password123!' })
      .expect(200);
    auditorToken = auditorRes.body.accessToken;
    auditorUserId = auditorRes.body.user.id;
    expect(auditorToken).toBeDefined();

    const focalRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'focal.cs@bu-qa.edu.pk', password: 'Password123!' })
      .expect(200);
    focalCsToken = focalRes.body.accessToken;
    csDepartmentId = focalRes.body.user.departmentId;
    expect(focalCsToken).toBeDefined();
    expect(csDepartmentId).toBeDefined();
  });

  it('2. SUPER_ADMIN creates cycle, adds 2 criteria, activates cycle, and assigns auditor to CS', async () => {
    const cycleRes = await request(app.getHttpServer())
      .post('/api/cycles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'E2E Test Audit Cycle',
        academicTerm: `E2E-${Date.now()}`,
        startDate: '2026-12-01T00:00:00Z',
        endDate: '2026-12-31T23:59:59Z',
      })
      .expect(201);
    testCycleId = cycleRes.body.id;
    expect(cycleRes.body.status).toBe(CycleStatus.DRAFT);

    const c1 = await request(app.getHttpServer())
      .post(`/api/cycles/${testCycleId}/criteria`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'E2E-01',
        category: 'Course Files',
        title: 'E2E Course Folder Check',
        description: 'Verify course folder completeness.',
        sortOrder: 1,
      })
      .expect(201);
    criterion1Id = c1.body.id;

    const c2 = await request(app.getHttpServer())
      .post(`/api/cycles/${testCycleId}/criteria`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'E2E-02',
        category: 'Exam Records',
        title: 'E2E Exam Moderation Check',
        description: 'Verify exam paper moderation.',
        sortOrder: 2,
      })
      .expect(201);
    criterion2Id = c2.body.id;

    const activateRes = await request(app.getHttpServer())
      .patch(`/api/cycles/${testCycleId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: CycleStatus.ACTIVE })
      .expect(200);
    expect(activateRes.body.status).toBe(CycleStatus.ACTIVE);

    await request(app.getHttpServer())
      .post(`/api/cycles/${testCycleId}/assignments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ departmentId: csDepartmentId, auditorId: auditorUserId })
      .expect(201);
  });

  it('3. DEPT_FOCAL_PERSON uploads valid PDF, downloads it, and is rejected on .exe upload', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4\n%E2E Test PDF\n%%EOF', 'utf-8');

    const uploadRes = await request(app.getHttpServer())
      .post('/api/evidence')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('cycleId', testCycleId!)
      .field('criterionId', criterion1Id)
      .field('notes', 'E2E test evidence PDF')
      .attach('file', pdfBuffer, {
        filename: 'course-folder.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    uploadedEvidenceId = uploadRes.body.id;
    uploadedStoredName = uploadRes.body.storedName;
    expect(uploadRes.body.mimeType).toBe('application/pdf');

    const downloadRes = await request(app.getHttpServer())
      .get(`/api/evidence/${uploadedEvidenceId}/download`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .expect(200);
    expect(downloadRes.headers['content-type']).toContain('application/pdf');

    await request(app.getHttpServer())
      .post('/api/evidence')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('cycleId', testCycleId!)
      .field('criterionId', criterion1Id)
      .attach('file', Buffer.from('MZ-fake-exe'), {
        filename: 'malware.exe',
        contentType: 'application/x-msdownload',
      })
      .expect(400);
  });

  it('4. AUDITOR rates criteria and verifies 75% compliance calculation', async () => {
    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: testCycleId,
        departmentId: csDepartmentId,
        criterionId: criterion1Id,
        rating: RatingValue.COMPLIANT,
        remarks: 'Fully compliant.',
      })
      .expect(200);

    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: testCycleId,
        departmentId: csDepartmentId,
        criterionId: criterion2Id,
        rating: RatingValue.PARTIALLY_COMPLIANT,
        remarks: 'Partially compliant.',
      })
      .expect(200);

    const complianceRes = await request(app.getHttpServer())
      .get(`/api/ratings/compliance?cycleId=${testCycleId}&departmentId=${csDepartmentId}`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .expect(200);

    expect(complianceRes.body.departments).toHaveLength(1);
    expect(complianceRes.body.departments[0].compliancePercent).toBe(75);
  });

  it('5-9. runs full Observation -> CAP -> REOPEN -> CAP v2 -> CLOSE lifecycle', async () => {
    // 5. Auditor logs MAJOR_NC observation
    const obsRes = await request(app.getHttpServer())
      .post('/api/observations')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: testCycleId,
        departmentId: csDepartmentId,
        criterionId: criterion2Id,
        severity: ObservationSeverity.MAJOR_NC,
        title: 'E2E Missing Moderation Signatures',
        description: 'Two exam papers lacked moderation sign-off.',
      })
      .expect(201);
    observationId = obsRes.body.id;
    expect(obsRes.body.status).toBe(ObservationStatus.OPEN);

    // 6. Focal person submits CAP (revision 1)
    const cap1Res = await request(app.getHttpServer())
      .post(`/api/observations/${observationId}/cap`)
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        rootCause: 'Late submission by instructors.',
        correctiveAction: 'Enforce 5-day pre-exam moderation deadline.',
        responsiblePerson: 'HoD CS',
        targetDate: '2026-12-28T00:00:00Z',
      })
      .expect(201);
    expect(cap1Res.body.status).toBe(ObservationStatus.CAP_SUBMITTED);
    expect(cap1Res.body.cap.revisionCount).toBe(1);

    // 7. Auditor reopens with remarks
    const reopenRes = await request(app.getHttpServer())
      .patch(`/api/observations/${observationId}/verify`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        decision: 'REOPEN',
        remarks: 'Please attach signed moderation evidence.',
      })
      .expect(200);
    expect(reopenRes.body.status).toBe(ObservationStatus.REOPENED);

    // 8. Focal person resubmits CAP (revision 2)
    const cap2Res = await request(app.getHttpServer())
      .post(`/api/observations/${observationId}/cap`)
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        rootCause: 'Late submission and missing central archive.',
        correctiveAction: 'Uploaded signed moderation checklists to archive.',
        responsiblePerson: 'HoD CS',
        targetDate: '2026-12-29T00:00:00Z',
      })
      .expect(201);
    expect(cap2Res.body.status).toBe(ObservationStatus.CAP_SUBMITTED);
    expect(cap2Res.body.cap.revisionCount).toBe(2);

    // 9a. Closing MAJOR_NC without remediation proof is blocked with 400
    await request(app.getHttpServer())
      .patch(`/api/observations/${observationId}/verify`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        decision: 'CLOSE',
        remarks: 'Attempt close without proof',
      })
      .expect(400);

    // 9b. Focal person uploads CAP remediation proof PDF
    const capProofBuffer = Buffer.from(
      '%PDF-1.4\n%Signed Moderation Proof\n%%EOF',
      'utf-8',
    );
    const capEvRes = await request(app.getHttpServer())
      .post(`/api/observations/${observationId}/cap/evidence`)
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('notes', 'Signed moderation proof attached')
      .attach('file', capProofBuffer, {
        filename: 'signed-moderation-proof.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    uploadedCapProofStoredName = capEvRes.body.storedName;

    // 9c. Auditor closes observation now that proof is attached
    const closeRes = await request(app.getHttpServer())
      .patch(`/api/observations/${observationId}/verify`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        decision: 'CLOSE',
        remarks: 'Verified signed moderation sheets.',
      })
      .expect(200);
    expect(closeRes.body.status).toBe(ObservationStatus.VERIFIED_CLOSED);
    expect(closeRes.body.closedAt).toBeTruthy();
  });

  it('10. SUPER_ADMIN fetches dashboard summary, PDF report, CSV report, /health, and /metrics', async () => {
    const summaryRes = await request(app.getHttpServer())
      .get(`/api/dashboard/summary?cycleId=${testCycleId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(summaryRes.body.kpis.overallCompliancePercent).toBe(75);
    expect(summaryRes.body.kpis.closedObservations).toBe(1);

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/reports/cycle/${testCycleId}/pdf`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['x-report-sha256']).toMatch(/^[a-f0-9]{64}$/);

    const csvRes = await request(app.getHttpServer())
      .get(`/api/reports/cycle/${testCycleId}/csv`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('E2E Missing Moderation Signatures');

    const healthRes = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    expect(healthRes.body.status).toBe('ok');

    const metricsRes = await request(app.getHttpServer())
      .get('/metrics')
      .expect(200);
    expect(metricsRes.text).toContain('http_request_duration_seconds');
    expect(metricsRes.text).toContain('audit_domain_actions_total');
  });
});
