process.env.NODE_ENV = 'test';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { RatingValue } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

describe('RBAC & Department Scoping (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let auditorToken: string;
  let focalCsToken: string;
  let focalSeToken: string;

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

    const [audRes, csRes, seRes] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'auditor@bu-qa.edu.pk', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'focal.cs@bu-qa.edu.pk', password: 'Password123!' }),
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'focal.se@bu-qa.edu.pk', password: 'Password123!' }),
    ]);

    auditorToken = audRes.body.accessToken;
    focalCsToken = csRes.body.accessToken;
    focalSeToken = seRes.body.accessToken;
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

  it('returns 403 when DEPT_FOCAL_PERSON (CS) attempts to submit a rating', async () => {
    const cycle = await prisma.auditCycle.findFirstOrThrow({
      include: { criteria: { take: 1 } },
    });
    const csDept = await prisma.department.findUniqueOrThrow({
      where: { code: 'CS' },
    });

    await request(app.getHttpServer())
      .put('/api/ratings')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .send({
        cycleId: cycle.id,
        departmentId: csDept.id,
        criterionId: cycle.criteria[0].id,
        rating: RatingValue.COMPLIANT,
      })
      .expect(403);
  });

  it('returns 403 when DEPT_FOCAL_PERSON (SE) attempts to submit a CAP on a CS observation', async () => {
    const csDept = await prisma.department.findUniqueOrThrow({
      where: { code: 'CS' },
    });
    const csObservation = await prisma.observation.findFirstOrThrow({
      where: { departmentId: csDept.id },
    });

    await request(app.getHttpServer())
      .post(`/api/observations/${csObservation.id}/cap`)
      .set('Authorization', `Bearer ${focalSeToken}`)
      .send({
        rootCause: 'Cross-department unauthorized attempt',
        correctiveAction: 'Should be blocked with 403',
        responsiblePerson: 'SE Focal',
        targetDate: '2026-12-30T00:00:00Z',
      })
      .expect(403);
  });
});
