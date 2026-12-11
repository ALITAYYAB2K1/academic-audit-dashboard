import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../generated/prisma/client';
import { RolesGuard } from './roles.guard';

describe('RolesGuard (4-Tier Multi-Campus RBAC)', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  const createMockContext = (role?: UserRole): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: role ? { userId: 'u-1', role } : undefined,
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('allows access when no @Roles metadata is defined on the route', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(createMockContext(UserRole.AUDITOR))).toBe(true);
  });

  it('allows SUPER_ADMIN and CAMPUS_ADMIN on admin routes', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.SUPER_ADMIN, UserRole.CAMPUS_ADMIN]);
    expect(guard.canActivate(createMockContext(UserRole.SUPER_ADMIN))).toBe(
      true,
    );
    expect(guard.canActivate(createMockContext(UserRole.CAMPUS_ADMIN))).toBe(
      true,
    );
  });

  it('blocks CAMPUS_ADMIN, AUDITOR, and DEPT_FOCAL_PERSON on SUPER_ADMIN-only routes', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.SUPER_ADMIN]);
    expect(() =>
      guard.canActivate(createMockContext(UserRole.CAMPUS_ADMIN)),
    ).toThrow(ForbiddenException);
    expect(() => guard.canActivate(createMockContext(UserRole.AUDITOR))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      guard.canActivate(createMockContext(UserRole.DEPT_FOCAL_PERSON)),
    ).toThrow(ForbiddenException);
  });

  it('allows AUDITOR and DEPT_FOCAL_PERSON on dual rating routes', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.AUDITOR, UserRole.DEPT_FOCAL_PERSON]);
    expect(guard.canActivate(createMockContext(UserRole.AUDITOR))).toBe(true);
    expect(
      guard.canActivate(createMockContext(UserRole.DEPT_FOCAL_PERSON)),
    ).toBe(true);
    expect(() =>
      guard.canActivate(createMockContext(UserRole.CAMPUS_ADMIN)),
    ).toThrow(ForbiddenException);
  });
});
