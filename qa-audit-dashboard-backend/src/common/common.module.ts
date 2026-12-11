import { Global, Module } from '@nestjs/common';
import { AuditLogService } from './services/audit-log.service';
import { FileSecurityService } from './services/file-security.service';

@Global()
@Module({
  providers: [AuditLogService, FileSecurityService],
  exports: [AuditLogService, FileSecurityService],
})
export class CommonModule {}
