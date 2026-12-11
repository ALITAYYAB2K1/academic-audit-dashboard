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
  EvidenceReviewStatus,
  NotificationType,
  ObservationSeverity,
  ObservationStatus,
  RatingValue,
} from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Full Multi-Campus QEC Audit Lifecycle (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let superAdminToken: string;
  let auditorToken: string;
  let focalCsToken: string;

  let auditorUserId: string;
  let auditorHomeDeptId: string;
  let csDepartmentId: string;
  let bsAiProgramId: string;

  let cycleAId: string | undefined;
  let cycleBId: string | undefined;
  let criterion1Id: string;
  let criterion2Id: string;
  let evidenceV1Id: string;
  let majorObsId: string;
  let openObsForCarryForwardId: string;

  const uploadedFiles: string[] = [];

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
    const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? './uploads');
    for (const storedName of uploadedFiles) {
      const filePath = path.join(uploadDir, path.basename(storedName));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    for (const cid of [cycleBId, cycleAId]) {
      if (cid) {
        await prisma.auditCycle
          .delete({ where: { id: cid } })
          .catch(() => undefined);
      }
    }

    await app.close();
  });

  it('1. SUPER_ADMIN logs in, creates Cycle A, clones NCEAC-2026 template, and activates cycle', async () => {
    const [adminRes, audRes, focalRes] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'rector@bu-qa.edu.pk', password: 'Password123!' })
        .expect(200),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'auditor@bu-qa.edu.pk', password: 'Password123!' })
        .expect(200),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'focal.cs@bu-qa.edu.pk', password: 'Password123!' })
        .expect(200),
    ]);

    superAdminToken = adminRes.body.accessToken;
    auditorToken = audRes.body.accessToken;
    auditorUserId = audRes.body.user.id;
    auditorHomeDeptId = audRes.body.user.departmentId;
    focalCsToken = focalRes.body.accessToken;
    csDepartmentId = focalRes.body.user.departmentId;

    const bsAi = await prisma.program.findUniqueOrThrow({
      where: {
        departmentId_code: { departmentId: csDepartmentId, code: 'BS-AI' },
      },
    });
    bsAiProgramId = bsAi.id;

    // Fetch NCEAC-2026 template
    const templatesRes = await request(app.getHttpServer())
      .get('/api/templates')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const nceac = templatesRes.body.find(
      (t: { code: string }) => t.code === 'NCEAC-2026',
    );
    expect(nceac).toBeDefined();

    // Create Cycle A
    const cycleRes = await request(app.getHttpServer())
      .post('/api/cycles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        title: 'E2E QEC Full Lifecycle Cycle A',
        academicTerm: `E2E-A-${Date.now()}`,
        startDate: '2026-12-01T00:00:00Z',
        endDate: '2026-12-31T23:59:59Z',
      })
      .expect(201);
    cycleAId = cycleRes.body.id;

    // Clone NCEAC-2026 template into Cycle A
    const cloneRes = await request(app.getHttpServer())
      .post(`/api/cycles/${cycleAId}/clone-template`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ templateId: nceac.id })
      .expect(201);
    expect(cloneRes.body.clonedCount).toBe(6);
    criterion1Id = cloneRes.body.criteria[0].id;
    criterion2Id = cloneRes.body.criteria[1].id;

    // Activate Cycle A
    const activateRes = await request(app.getHttpServer())
      .patch(`/api/cycles/${cycleAId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: CycleStatus.ACTIVE })
      .expect(200);
    expect(activateRes.body.status).toBe(CycleStatus.ACTIVE);
  });

  it('2. Conflict-of-Interest guard blocks home-dept assignment (400); valid assignment succeeds (201) + notifies auditor', async () => {
    expect(auditorHomeDeptId).toBeTruthy();

    // COI block: assigning auditor to their own home department (EE) -> 400
    await request(app.getHttpServer())
      .post(`/api/cycles/${cycleAId}/assignments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ departmentId: auditorHomeDeptId, auditorId: auditorUserId })
      .expect(400);

    // Valid assignment to CS -> 201
    await request(app.getHttpServer())
      .post(`/api/cycles/${cycleAId}/assignments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ departmentId: csDepartmentId, auditorId: auditorUserId })
      .expect(201);

    // Allow async event listener to persist notification
    await new Promise((r) => setTimeout(r, 150));

    const notifRes = await request(app.getHttpServer())
      .get('/api/notifications')
      .set('Authorization', `Bearer ${auditorToken}`)
      .expect(200);
    expect(
      notifRes.body.items.some(
        (n: { type: string; entityId: string }) =>
          n.type === NotificationType.AUDITOR_ASSIGNED &&
          n.entityId === cycleAId,
      ),
    ).toBe(true);
  });

  it('3. Focal submits SELF_ASSESSMENT, uploads Evidence v1 (BS-AI), Auditor marks NEEDS_REVISION, Focal uploads v2', async () => {
    // Self-Assessment ratings (both COMPLIANT -> 100% self-assessed)
    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        cycleId: cycleAId,
        departmentId: csDepartmentId,
        criterionId: criterion1Id,
        rating: RatingValue.COMPLIANT,
        remarks: 'Self-assessed compliant',
      })
      .expect(200);

    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        cycleId: cycleAId,
        departmentId: csDepartmentId,
        criterionId: criterion2Id,
        rating: RatingValue.COMPLIANT,
      })
      .expect(200);

    // Upload Evidence v1 tagged to BS-AI
    const pdfV1 = Buffer.from('%PDF-1.4\n%Evidence v1\n%%EOF', 'utf-8');
    const v1Res = await request(app.getHttpServer())
      .post('/api/evidence')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('cycleId', cycleAId!)
      .field('criterionId', criterion1Id)
      .field('programId', bsAiProgramId)
      .field('notes', 'Initial BS-AI upload')
      .attach('file', pdfV1, {
        filename: 'bs-ai-folders.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    expect(v1Res.body.version).toBe(1);
    expect(v1Res.body.program.code).toBe('BS-AI');
    evidenceV1Id = v1Res.body.id;
    uploadedFiles.push(v1Res.body.storedName);

    // Auditor reviews v1 -> NEEDS_REVISION
    const reviewRes = await request(app.getHttpServer())
      .patch(`/api/evidence/${evidenceV1Id}/review`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        reviewStatus: 'NEEDS_REVISION',
        reviewRemarks: 'Missing HoD signature on page 2',
      })
      .expect(200);
    expect(reviewRes.body.reviewStatus).toBe(
      EvidenceReviewStatus.NEEDS_REVISION,
    );

    // Focal uploads v2 (same cycle, dept, criterion, program -> version === 2)
    const pdfV2 = Buffer.from('%PDF-1.4\n%Evidence v2 signed\n%%EOF', 'utf-8');
    const v2Res = await request(app.getHttpServer())
      .post('/api/evidence')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('cycleId', cycleAId!)
      .field('criterionId', criterion1Id)
      .field('programId', bsAiProgramId)
      .field('notes', 'Revised with HoD signature')
      .attach('file', pdfV2, {
        filename: 'bs-ai-folders-signed.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    expect(v2Res.body.version).toBe(2);
    uploadedFiles.push(v2Res.body.storedName);
  });

  it('4. Auditor submits AUDITOR_RATING and checklist computes selfCompliance, auditorCompliance & readinessGap', async () => {
    // Criterion 1 (weight 3) = COMPLIANT, Criterion 2 (weight 3) = NON_COMPLIANT => Auditor 50%, Self 100%, Gap -50%
    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: cycleAId,
        departmentId: csDepartmentId,
        criterionId: criterion1Id,
        rating: RatingValue.COMPLIANT,
      })
      .expect(200);

    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: cycleAId,
        departmentId: csDepartmentId,
        criterionId: criterion2Id,
        rating: RatingValue.NON_COMPLIANT,
      })
      .expect(200);

    const checklistRes = await request(app.getHttpServer())
      .get(
        `/api/ratings/checklist?cycleId=${cycleAId}&departmentId=${csDepartmentId}`,
      )
      .set('Authorization', `Bearer ${auditorToken}`)
      .expect(200);

    expect(checklistRes.body.selfCompliance.weightedCompliancePercent).toBe(100);
    expect(checklistRes.body.auditorCompliance.weightedCompliancePercent).toBe(
      50,
    );
    expect(checklistRes.body.readinessGap).toBe(-50);
  });

  it('5. MAJOR_NC closure requires CAP proof (400 without proof -> upload proof -> 200 VERIFIED_CLOSED)', async () => {
    const obsRes = await request(app.getHttpServer())
      .post('/api/observations')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: cycleAId,
        departmentId: csDepartmentId,
        programId: bsAiProgramId,
        criterionId: criterion2Id,
        severity: ObservationSeverity.MAJOR_NC,
        title: 'E2E Major NC Requiring Remediation Proof',
        description: 'Faculty dossiers incomplete for BS-AI.',
      })
      .expect(201);
    majorObsId = obsRes.body.id;

    // Focal submits CAP
    await request(app.getHttpServer())
      .post(`/api/observations/${majorObsId}/cap`)
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        rootCause: 'Dossiers were archived offline.',
        correctiveAction: 'Digitized and verified all faculty dossiers.',
        responsiblePerson: 'HoD CS',
        targetDate: '2026-12-30T00:00:00Z',
      })
      .expect(201);

    // Attempt CLOSE without proof -> 400
    await request(app.getHttpServer())
      .patch(`/api/observations/${majorObsId}/verify`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ decision: 'CLOSE', remarks: 'No proof yet' })
      .expect(400);

    // Focal uploads CAP proof PDF
    const proofBuf = Buffer.from('%PDF-1.4\n%CAP Proof\n%%EOF', 'utf-8');
    const proofRes = await request(app.getHttpServer())
      .post(`/api/observations/${majorObsId}/cap/evidence`)
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('notes', 'Verified faculty dossier bundle')
      .attach('file', proofBuf, {
        filename: 'faculty-proof.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    uploadedFiles.push(proofRes.body.storedName);

    // Auditor CLOSE now succeeds -> 200
    const closeRes = await request(app.getHttpServer())
      .patch(`/api/observations/${majorObsId}/verify`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ decision: 'CLOSE', remarks: 'Proof verified and accepted.' })
      .expect(200);
    expect(closeRes.body.status).toBe(ObservationStatus.VERIFIED_CLOSED);
  });

  it('6. Carry-forward clones unresolved observations from Cycle A to Cycle B with carriedFromObservationId', async () => {
    // Log an OPEN observation in Cycle A
    const openObsRes = await request(app.getHttpServer())
      .post('/api/observations')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: cycleAId,
        departmentId: csDepartmentId,
        criterionId: criterion2Id,
        severity: ObservationSeverity.MINOR_NC,
        title: 'E2E Unresolved Observation to Carry Forward',
        description: 'Remains open at cycle end.',
      })
      .expect(201);
    openObsForCarryForwardId = openObsRes.body.id;

    // Create Cycle B
    const cycleBRes = await request(app.getHttpServer())
      .post('/api/cycles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        title: 'E2E QEC Carry-Forward Target Cycle B',
        academicTerm: `E2E-B-${Date.now()}`,
        startDate: '2027-01-01T00:00:00Z',
        endDate: '2027-04-30T23:59:59Z',
      })
      .expect(201);
    cycleBId = cycleBRes.body.id;

    // Carry forward from Cycle A -> Cycle B
    const cfRes = await request(app.getHttpServer())
      .post(`/api/cycles/${cycleBId}/carry-forward`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ sourceCycleId: cycleAId })
      .expect(201);
    expect(cfRes.body.carriedCount).toBe(1);

    // Verify cloned observation links via carriedFromObservationId
    const carriedList = await request(app.getHttpServer())
      .get(`/api/observations?cycleId=${cycleBId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(carriedList.body.items.length).toBe(1);
    expect(carriedList.body.items[0].carriedFromObservationId).toBe(
      openObsForCarryForwardId,
    );
  });

  it('7. Verifies dashboard summary (campusComparison & cycleTrends), SHA-256 PDF, streaming ZIP dossier, notifications, /health & /metrics', async () => {
    const summaryRes = await request(app.getHttpServer())
      .get(`/api/dashboard/summary?cycleId=${cycleAId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(Array.isArray(summaryRes.body.campusComparison)).toBe(true);
    expect(Array.isArray(summaryRes.body.cycleTrends)).toBe(true);
    expect(summaryRes.body.cycleTrends.length).toBeGreaterThanOrEqual(2);

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/reports/cycle/${cycleAId}/pdf`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['x-report-sha256']).toMatch(/^[a-f0-9]{64}$/);

    const zipRes = await request(app.getHttpServer())
      .get(
        `/api/reports/cycle/${cycleAId}/department/${csDepartmentId}/dossier`,
      )
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(zipRes.headers['content-type']).toContain('application/zip');

    await request(app.getHttpServer())
      .get('/api/notifications')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    await request(app.getHttpServer()).get('/health').expect(200);
    await request(app.getHttpServer()).get('/metrics').expect(200);
  });
});
