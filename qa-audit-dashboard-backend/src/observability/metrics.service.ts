import { Injectable } from '@nestjs/common';
import {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry: Registry;
  private readonly httpRequestDuration: Histogram<
    'method' | 'route' | 'status_code'
  >;
  private readonly auditDomainActionsTotal: Counter<'action'>;

  constructor() {
    this.registry = new Registry();
    collectDefaultMetrics({ register: this.registry });

    this.httpRequestDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });

    this.auditDomainActionsTotal = new Counter({
      name: 'audit_domain_actions_total',
      help: 'Total number of audited domain actions recorded',
      labelNames: ['action'],
      registers: [this.registry],
    });
  }

  observeHttpDuration(
    method: string,
    route: string,
    statusCode: number,
    durationSeconds: number,
  ): void {
    this.httpRequestDuration
      .labels(method, route, String(statusCode))
      .observe(durationSeconds);
  }

  incrementDomainAction(action: string): void {
    this.auditDomainActionsTotal.labels(action).inc();
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
