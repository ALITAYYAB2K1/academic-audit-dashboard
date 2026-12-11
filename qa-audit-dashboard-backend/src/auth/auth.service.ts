import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { Prisma, UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { LoginDto } from './dto/login.dto';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const BCRYPT_ROUNDS = 12;

// Constant-time dummy hash for unknown emails to prevent user enumeration
const DUMMY_BCRYPT_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKxGhu6S3C6B7zQ6a6hJ0u8xE5P7K4a2w7a1e';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  campusId: true,
  departmentId: true,
  isActive: true,
  campus: {
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
      type: true,
    },
  },
  department: {
    select: {
      id: true,
      code: true,
      name: true,
      faculty: true,
      campusId: true,
    },
  },
} as const;

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditLogService: AuditLogService,
  ) {}

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private async issueSessionTokens(
    user: {
      id: string;
      email: string;
      role: UserRole;
      campusId: string | null;
      departmentId: string | null;
      tokenVersion: number;
    },
    meta?: SessionMeta,
  ) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      campusId: user.campusId,
      departmentId: user.departmentId,
      tokenVersion: user.tokenVersion,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    const rawRefreshToken = crypto.randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        userAgent: meta?.userAgent?.slice(0, 255) ?? null,
        ipAddress: meta?.ipAddress?.slice(0, 64) ?? null,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }

  async login(dto: LoginDto, meta?: SessionMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const now = new Date();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        ...SAFE_USER_SELECT,
        passwordHash: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      // Uniform timing against email enumeration
      await bcrypt.compare(dto.password, DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      throw new HttpException(
        'Account temporarily locked due to repeated failed login attempts. Try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!user.isActive) {
      await bcrypt.compare(dto.password, DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(now.getTime() + LOCKOUT_DURATION_MS)
        : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });

      if (shouldLock) {
        await this.auditLogService.log({
          actorId: user.id,
          action: 'ACCOUNT_LOCKED',
          entityType: 'User',
          entityId: user.id,
          metadata: {
            failedLoginAttempts: nextAttempts,
            lockedUntil: lockedUntil?.toISOString(),
            ipAddress: meta?.ipAddress,
          },
        });
      }

      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
    }

    const { accessToken, refreshToken } = await this.issueSessionTokens(
      user,
      meta,
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        campusId: user.campusId,
        departmentId: user.departmentId,
        campus: user.campus,
        department: user.department,
      },
    };
  }

  async refresh(rawRefreshToken: string | undefined, meta?: SessionMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token missing');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            ...SAFE_USER_SELECT,
            tokenVersion: true,
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();

    // Reuse detection: if a revoked token is presented again, revoke ALL sessions for this user
    if (existing.revokedAt) {
      await this.prisma.$transaction([
        this.prisma.refreshToken.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: now },
        }),
        this.prisma.user.update({
          where: { id: existing.userId },
          data: { tokenVersion: { increment: 1 } },
        }),
      ]);

      await this.auditLogService.log({
        actorId: existing.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        entityType: 'User',
        entityId: existing.userId,
        metadata: { ipAddress: meta?.ipAddress },
      });

      throw new UnauthorizedException(
        'Refresh token reuse detected. All sessions revoked.',
      );
    }

    if (existing.expiresAt <= now || !existing.user.isActive) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Refresh token expired');
    }

    // Revoke current token and issue rotated replacement
    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: now },
    });

    const { accessToken, refreshToken } = await this.issueSessionTokens(
      existing.user,
      meta,
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: existing.user.id,
        email: existing.user.email,
        fullName: existing.user.fullName,
        role: existing.user.role,
        campusId: existing.user.campusId,
        departmentId: existing.user.departmentId,
        campus: existing.user.campus,
        department: existing.user.department,
      },
    };
  }

  async logout(rawRefreshToken: string | undefined) {
    if (!rawRefreshToken) {
      return { ok: true };
    }
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or not found');
    }

    return user;
  }

  async listUsers(query: ListUsersQueryDto, caller: RequestUser) {
    const where: Prisma.UserWhereInput = {};

    if (query.role) {
      where.role = query.role;
    }

    if (caller.role === UserRole.CAMPUS_ADMIN) {
      if (!caller.campusId) {
        return [];
      }
      if (query.campusId && query.campusId !== caller.campusId) {
        throw new ForbiddenException(
          'Campus Admin can only list users belonging to their own campus',
        );
      }
      where.campusId = caller.campusId;
    } else if (query.campusId) {
      where.campusId = query.campusId;
    }

    return this.prisma.user.findMany({
      where,
      select: SAFE_USER_SELECT,
      orderBy: { fullName: 'asc' },
    });
  }

  async createUser(dto: CreateUserDto, caller: RequestUser) {
    if (dto.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Creating SUPER_ADMIN accounts via API is not permitted',
      );
    }

    let targetCampusId: string | null = dto.campusId ?? null;

    if (caller.role === UserRole.CAMPUS_ADMIN) {
      if (!caller.campusId) {
        throw new ForbiddenException(
          'Campus Admin account is not associated with any campus',
        );
      }
      if (dto.role === UserRole.CAMPUS_ADMIN) {
        throw new ForbiddenException(
          'Campus Admin can only create AUDITOR or DEPT_FOCAL_PERSON accounts',
        );
      }
      if (dto.campusId && dto.campusId !== caller.campusId) {
        throw new ForbiddenException(
          'Campus Admin cannot create users in another campus',
        );
      }
      targetCampusId = caller.campusId;
    } else {
      if (!targetCampusId) {
        throw new BadRequestException(
          'campusId is required when creating campus-scoped users',
        );
      }
    }

    const campus = await this.prisma.campus.findUnique({
      where: { id: targetCampusId },
      select: { id: true, code: true },
    });
    if (!campus) {
      throw new NotFoundException(
        `Campus with ID "${targetCampusId}" not found`,
      );
    }

    let targetDepartmentId: string | null = dto.departmentId ?? null;
    if (dto.role === UserRole.DEPT_FOCAL_PERSON) {
      if (!targetDepartmentId) {
        throw new BadRequestException(
          'departmentId is required when creating a DEPT_FOCAL_PERSON user',
        );
      }
    }

    if (targetDepartmentId) {
      const dept = await this.prisma.department.findUnique({
        where: { id: targetDepartmentId },
        select: { id: true, campusId: true },
      });
      if (!dept) {
        throw new NotFoundException(
          `Department with ID "${targetDepartmentId}" not found`,
        );
      }
      if (dept.campusId !== targetCampusId) {
        throw new ForbiddenException(
          'Target department does not belong to the specified campus',
        );
      }
    } else {
      targetDepartmentId = null;
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `User with email "${normalizedEmail}" already exists`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          fullName: dto.fullName.trim(),
          role: dto.role,
          campusId: targetCampusId,
          departmentId: targetDepartmentId,
        },
        select: SAFE_USER_SELECT,
      });

      await this.auditLogService.log(
        {
          actorId: caller.userId,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: created.id,
          metadata: {
            email: created.email,
            role: created.role,
            campusId: created.campusId,
            departmentId: created.departmentId,
          },
        },
        tx,
      );

      return created;
    });
  }
}
