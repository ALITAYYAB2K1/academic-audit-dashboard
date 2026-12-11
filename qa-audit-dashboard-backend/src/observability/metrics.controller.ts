import { Controller, Get, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { MetricsService } from './metrics.service';

@ApiTags('Observability')
@SkipThrottle()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  @ApiOperation({ summary: 'Expose Prometheus metrics in text format' })
  async getMetrics(): Promise<StreamableFile> {
    const metricsText = await this.metricsService.getMetrics();
    return new StreamableFile(Buffer.from(metricsText, 'utf-8'), {
      type: this.metricsService.getContentType(),
    });
  }
}
