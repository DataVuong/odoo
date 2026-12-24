import { Controller, Get } from '@nestjs/common';
import type { HealthCheckResponse } from '@erp/shared';
import { Public } from '../rbac/decorators';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  async getHealth(): Promise<HealthCheckResponse> {
    return this.healthService.check();
  }
}
