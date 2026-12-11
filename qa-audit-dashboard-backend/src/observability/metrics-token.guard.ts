import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class MetricsTokenGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const configuredToken = this.configService
      .get<string>('METRICS_TOKEN')
      ?.trim();
    if (!configuredToken) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const rawHeader = req.headers['x-metrics-token'];
    const provided = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (!provided) {
      throw new ForbiddenException('Missing X-Metrics-Token header');
    }

    const expectedBuf = Buffer.from(configuredToken, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');

    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new ForbiddenException('Invalid X-Metrics-Token header');
    }

    return true;
  }
}
