process.env.NODE_ENV = 'test';

import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { applySecurityConfig } from '../src/common/utils/security-setup';
import {
  CycleStatus,
  ObservationSeverity,
} from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Production Security Hardening (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let focalCsToken: string;
  let auditorToken: string;
  let superAdminToken: string;
  let activeCycleId: string;
  let criterionId: string;
  let csDepartmentId: string;
  let formulaObsId: string | undefined;

  const lockoutTargetEmail = 'focal.bba@bu-qa.edu.pk';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ bodyParser: false });
    applySecurityConfig(app, app.get(ConfigService));
    await app.init();

    prisma = app.get(PrismaService);

    // Ensure lockout test user starts unlocked
    await prisma.user.update({
      where: { email: lockoutTargetEmail },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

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
    focalCsToken = focalRes.body.accessToken;
    csDepartmentId = focalRes.body.user.departmentId;

    const activeCycle = await prisma.auditCycle.findFirstOrThrow({
      where: { status: CycleStatus.ACTIVE },
      include: { criteria: { take: 1, orderBy: { sortOrder: 'asc' } } },
    });
    activeCycleId = activeCycle.id;
    criterionId = activeCycle.criteria[0].id;
  });

  afterAll(async () => {
    // Always unlock test user & clean up formula observation
    await prisma.user
      .update({
        where: { email: lockoutTargetEmail },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      })
      .catch(() => undefined);

    if (formulaObsId) {
      await prisma.observation
        .delete({ where: { id: formulaObsId } })
        .catch(() => undefined);
    }

    await app.close();
  });

  it('1. Security headers are set (nosniff, DENY frameguard, no X-Powered-By)', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('2. Spoofed MIME file upload (MZ executable bytes with application/pdf) is rejected with 400', async () => {
    const fakeExeAsPdf = Buffer.from(
      'MZ\x90\x00\x03\x00\x00\x00fake-executable-payload',
      'binary',
    );

    const res = await request(app.getHttpServer())
      .post('/api/evidence')
      .set('Authorization', `Bearer ${focalCsToken}`)
      .field('cycleId', activeCycleId)
      .field('criterionId', criterionId)
      .attach('file', fakeExeAsPdf, {
        filename: 'malicious.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    expect(String(res.body.message)).toMatch(/signature|MIME/i);
  });

  it('3. Account lockout triggers after 5 failed attempts and returns 429 on 6th attempt', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: lockoutTargetEmail, password: 'WrongPassword999!' })
        .expect(401);
    }

    const lockedRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: lockoutTargetEmail, password: 'Password123!' })
      .expect(429);

    expect(String(lockedRes.body.message)).toMatch(/locked/i);

    // Reset lock state immediately
    await prisma.user.update({
      where: { email: lockoutTargetEmail },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  });

  it('4. Refresh token rotates on /api/auth/refresh and revoked token is rejected after /api/auth/logout', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'focal.bba@bu-qa.edu.pk', password: 'Password123!' })
      .expect(200);

    const initialCookies = loginRes.headers['set-cookie'] as
      | string[]
      | undefined;
    expect(initialCookies).toBeDefined();
    const firstRefreshCookie = initialCookies!.find((c) =>
      c.startsWith('bu_refresh_token='),
    );
    expect(firstRefreshCookie).toBeDefined();
    expect(firstRefreshCookie).toContain('HttpOnly');

    // Refresh succeeds and issues rotated cookie
    const refreshRes = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', [firstRefreshCookie!])
      .expect(200);

    expect(refreshRes.body.accessToken).toBeTruthy();
    const rotatedCookies = refreshRes.headers['set-cookie'] as
      | string[]
      | undefined;
    const secondRefreshCookie = rotatedCookies?.find((c) =>
      c.startsWith('bu_refresh_token='),
    );
    expect(secondRefreshCookie).toBeDefined();
    expect(secondRefreshCookie).not.toBe(firstRefreshCookie);

    // Logout revokes the rotated refresh token
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', [secondRefreshCookie!])
      .expect(200);

    // Reusing the revoked refresh token returns 401
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', [secondRefreshCookie!])
      .expect(401);
  });

  it('5. CSV export prefixes formula-starting cells with a single quote to prevent formula injection', async () => {
    const formulaTitle = '=HYPERLINK("http://evil.example","Click")';
    const obsRes = await request(app.getHttpServer())
      .post('/api/observations')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        cycleId: activeCycleId,
        departmentId: csDepartmentId,
        criterionId,
        severity: ObservationSeverity.OFI,
        title: formulaTitle,
        description: 'Formula injection test observation',
      })
      .expect(201);
    formulaObsId = obsRes.body.id;

    const csvRes = await request(app.getHttpServer())
      .get(`/api/reports/cycle/${activeCycleId}/csv`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    expect(csvRes.text).toContain("'=HYPERLINK(");
  });
});
