import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metricsService: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<
      Request & { route?: { path?: string } }
    >();
    const response = http.getResponse<Response>();

    const startNs = process.hrtime.bigint();
    const method = request.method;
    const route = request.route?.path
      ? `${request.baseUrl ?? ''}${request.route.path}`
      : request.path;

    return next.handle().pipe(
      tap({
        next: () => {
          const durationSeconds =
            Number(process.hrtime.bigint() - startNs) / 1e9;
          this.metricsService.observeHttpDuration(
            method,
            route,
            response.statusCode,
            durationSeconds,
          );
        },
        error: (err: unknown) => {
          const durationSeconds =
            Number(process.hrtime.bigint() - startNs) / 1e9;
          const statusCode =
            err instanceof HttpException ? err.getStatus() : 500;
          this.metricsService.observeHttpDuration(
            method,
            route,
            statusCode,
            durationSeconds,
          );
        },
      }),
    );
  }
}
