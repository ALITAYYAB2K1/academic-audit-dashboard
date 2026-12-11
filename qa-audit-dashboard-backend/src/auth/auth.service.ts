import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { Prisma, UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { LoginDto } from './dto/login.dto';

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

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        ...SAFE_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('User account is deactivated');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      campusId: user.campusId,
      departmentId: user.departmentId,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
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
      // SUPER_ADMIN creating CAMPUS_ADMIN / AUDITOR / DEPT_FOCAL_PERSON
      if (!targetCampusId) {
        throw new BadRequestException(
          'campusId is required when creating campus-scoped users',
        );
      }
    }

    // Verify target campus exists
    const campus = await this.prisma.campus.findUnique({
      where: { id: targetCampusId },
      select: { id: true, code: true },
    });
    if (!campus) {
      throw new NotFoundException(`Campus with ID "${targetCampusId}" not found`);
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

    const passwordHash = await bcrypt.hash(dto.password, 10);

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
