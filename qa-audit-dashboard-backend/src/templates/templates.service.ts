import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { AuditLogService } from '../common/services/audit-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTemplateDto } from './dto/create-template.dto';

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async findAll() {
    return this.prisma.checklistTemplate.findMany({
      orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
        },
        _count: {
          select: { items: true },
        },
      },
    });
  }

  async create(dto: CreateTemplateDto, user: RequestUser) {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.checklistTemplate.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `Checklist template with code "${normalizedCode}" already exists`,
      );
    }

    const seenItemCodes = new Set<string>();
    for (const item of dto.items) {
      const code = item.code.trim().toUpperCase();
      if (seenItemCodes.has(code)) {
        throw new BadRequestException(
          `Duplicate criterion code "${code}" inside template`,
        );
      }
      seenItemCodes.add(code);
    }

    return this.prisma.$transaction(async (tx) => {
      const template = await tx.checklistTemplate.create({
        data: {
          code: normalizedCode,
          name: dto.name.trim(),
          accreditationBody: dto.accreditationBody.trim().toUpperCase(),
          description: dto.description.trim(),
          isSystem: false,
          createdById: user.userId,
          items: {
            create: dto.items.map((item, idx) => ({
              code: item.code.trim().toUpperCase(),
              category: item.category.trim(),
              title: item.title.trim(),
              description: item.description.trim(),
              weight: item.weight ?? 1,
              sortOrder: item.sortOrder ?? idx + 1,
            })),
          },
        },
        include: {
          items: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { items: true } },
        },
      });

      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'TEMPLATE_CREATED',
          entityType: 'ChecklistTemplate',
          entityId: template.id,
          metadata: {
            code: template.code,
            accreditationBody: template.accreditationBody,
            itemCount: template.items.length,
          },
        },
        tx,
      );

      return template;
    });
  }

  async remove(id: string, user: RequestUser) {
    const existing = await this.prisma.checklistTemplate.findUnique({
      where: { id },
      select: { id: true, code: true, isSystem: true },
    });

    if (!existing) {
      throw new NotFoundException(`Checklist template with ID "${id}" not found`);
    }

    if (existing.isSystem) {
      throw new BadRequestException(
        'System checklist templates cannot be deleted',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.checklistTemplate.delete({ where: { id } });
      await this.auditLogService.log(
        {
          actorId: user.userId,
          action: 'TEMPLATE_DELETED',
          entityType: 'ChecklistTemplate',
          entityId: id,
          metadata: { code: existing.code },
        },
        tx,
      );
    });

    return { deleted: true, id };
  }
}
