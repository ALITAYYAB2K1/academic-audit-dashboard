import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { diskStorage } from 'multer';
import { EvidenceController } from './evidence.controller';
import { EvidenceService } from './evidence.service';

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const uploadDir = path.resolve(
          configService.get<string>('UPLOAD_DIR') ?? './uploads',
        );
        fs.mkdirSync(uploadDir, { recursive: true });

        return {
          storage: diskStorage({
            destination: (_req, _file, cb) => {
              fs.mkdirSync(uploadDir, { recursive: true });
              cb(null, uploadDir);
            },
            filename: (_req, file, cb) => {
              const ext = path.extname(file.originalname).toLowerCase();
              cb(null, `${crypto.randomUUID()}${ext}`);
            },
          }),
        };
      },
    }),
  ],
  controllers: [EvidenceController],
  providers: [EvidenceService],
  exports: [EvidenceService],
})
export class EvidenceModule {}
