import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { RequestUser } from '../common/interfaces/request-user.interface';
import { UserRole } from '../generated/prisma/client';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications & Escalations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Get latest 30 notifications and unread count for the authenticated user',
  })
  listMine(@CurrentUser() user: RequestUser) {
    return this.notificationsService.getForUser(user.userId);
  }

  @Patch('read-all')
  @ApiOperation({
    summary: 'Mark all notifications as read for the authenticated user',
  })
  markAllRead(@CurrentUser() user: RequestUser) {
    return this.notificationsService.markAllRead(user.userId);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a single notification as read' })
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.notificationsService.markRead(id, user.userId);
  }

  @Post('run-escalation-scan')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary:
      'Trigger the daily CAP due-soon and overdue escalation scan on demand (SUPER_ADMIN only)',
  })
  runEscalationScan(@CurrentUser() user: RequestUser) {
    return this.notificationsService.runDailyEscalationScan(
      new Date(),
      user.userId,
    );
  }
}
