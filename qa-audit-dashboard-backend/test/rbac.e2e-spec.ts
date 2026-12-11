process.env.NODE_ENV = 'test';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { RatingValue, UserRole } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Multi-Campus RBAC & Tenant Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let campusAdminE8Token: string;
  let auditorToken: string;
  let focalCsToken: string;
  let focalBbaToken: string;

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

    const [e8AdminRes, audRes, csRes, bbaRes] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'admin.isbe8@bu-qa.edu.pk', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'auditor@bu-qa.edu.pk', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'focal.cs@bu-qa.edu.pk', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'focal.bba@bu-qa.edu.pk', password: 'Password123!' }),
    ]);

    campusAdminE8Token = e8AdminRes.body.accessToken;
    auditorToken = audRes.body.accessToken;
    focalCsToken = csRes.body.accessToken;
    focalBbaToken = bbaRes.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 401 for unauthenticated request to GET /api/cycles', async () => {
    await request(app.getHttpServer()).get('/api/cycles').expect(401);
  });

  it('returns 403 when AUDITOR attempts to create an Audit Cycle', async () => {
    await request(app.getHttpServer())
      .post('/api/cycles')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        title: 'Unauthorized Cycle',
        academicTerm: 'Fall-2099',
        startDate: '2099-01-01T00:00:00Z',
        endDate: '2099-02-01T00:00:00Z',
      })
      .expect(403);
  });

  it('returns 403 when AUDITOR attempts to clone a ChecklistTemplate into a cycle', async () => {
    const cycle = await prisma.auditCycle.findFirstOrThrow({
      where: { academicTerm: 'Fall-2026' },
    });
    const tpl = await prisma.checklistTemplate.findFirstOrThrow();

    await request(app.getHttpServer())
      .post(`/api/cycles/${cycle.id}/clone-template`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ templateId: tpl.id })
      .expect(403);
  });

  it('returns 403 when DEPT_FOCAL_PERSON (CS) attempts to submit a self-assessment for Management Sciences (BBA)', async () => {
    const cycle = await prisma.auditCycle.findFirstOrThrow({
      where: { academicTerm: 'Fall-2026' },
      include: { criteria: { take: 1 } },
    });
    const bbaDept = await prisma.department.findFirstOrThrow({
      where: { code: 'BBA', campus: { code: 'ISB-E8' } },
    });

    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        cycleId: cycle.id,
        departmentId: bbaDept.id,
        criterionId: cycle.criteria[0].id,
        rating: RatingValue.COMPLIANT,
      })
      .expect(403);
  });

  it('returns 403 when DEPT_FOCAL_PERSON (CS) attempts to submit a CAP on a BBA observation', async () => {
    const bbaDept = await prisma.department.findFirstOrThrow({
      where: { code: 'BBA', campus: { code: 'ISB-E8' } },
    });
    const bbaObservation = await prisma.observation.findFirstOrThrow({
      where: { departmentId: bbaDept.id },
    });

    await request(app.getHttpServer())
      .post(`/api/observations/${bbaObservation.id}/cap`)
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        rootCause: 'Cross-department unauthorized attempt',
        correctiveAction: 'Should be blocked with 403',
        responsiblePerson: 'CS Focal',
        targetDate: '2026-12-30T00:00:00Z',
      })
      .expect(403);
  });

  it('returns 403 when DEPT_FOCAL_PERSON (BBA) attempts to submit a CAP on a CS observation', async () => {
    const csDept = await prisma.department.findFirstOrThrow({
      where: { code: 'CS', campus: { code: 'ISB-E8' } },
    });
    const csObservation = await prisma.observation.findFirstOrThrow({
      where: { departmentId: csDept.id },
    });

    await request(app.getHttpServer())
      .post(`/api/observations/${csObservation.id}/cap`)
      .set('Authorization', `Bearer ${focalBbaToken}`)
      .send({
        rootCause: 'Cross-department unauthorized attempt',
        correctiveAction: 'Should be blocked with 403',
        responsiblePerson: 'BBA Focal',
        targetDate: '2026-12-30T00:00:00Z',
      })
      .expect(403);
  });

  it('returns 403 when CAMPUS_ADMIN (ISB-E8) attempts to create a department in Karachi Campus (KHI)', async () => {
    const khiCampus = await prisma.campus.findUniqueOrThrow({
      where: { code: 'KHI' },
    });

    await request(app.getHttpServer())
      .post('/api/departments')
      .set('Authorization', `Bearer ${campusAdminE8Token}`)
      .send({
        campusId: khiCampus.id,
        code: 'CYBER',
        name: 'Department of Cyber Security',
        faculty: 'School of Engineering',
      })
      .expect(403);
  });

  it('returns 403 when CAMPUS_ADMIN (ISB-E8) attempts to create a user in Karachi Campus (KHI)', async () => {
    const khiCampus = await prisma.campus.findUniqueOrThrow({
      where: { code: 'KHI' },
    });

    await request(app.getHttpServer())
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${campusAdminE8Token}`)
      .send({
        email: `unauth.khi.${Date.now()}@bu-qa.edu.pk`,
        password: 'Password123!',
        fullName: 'Cross Campus User',
        role: UserRole.AUDITOR,
        campusId: khiCampus.id,
      })
      .expect(403);
  });

  it('returns 403 when CAMPUS_ADMIN attempts to create a new Campus (POST /api/campuses)', async () => {
    await request(app.getHttpServer())
      .post('/api/campuses')
      .set('Authorization', `Bearer ${campusAdminE8Token}`)
      .send({
        code: 'UNAUTH',
        name: 'Unauthorized Campus',
        city: 'Multan',
        type: 'CAMPUS',
      })
      .expect(403);
  });
});
