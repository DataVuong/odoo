import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateEsgEmissionSchema,
  CreateEsgMetricSchema,
  type EsgDashboardDto,
  type EsgEmissionEntryDto,
  type EsgMetricDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { EsgService } from './esg.service';

@RequireModule('esg')
@Controller('esg')
export class EsgController {
  constructor(private readonly esgService: EsgService) {}

  @Get('dashboard')
  @RequirePermission('esg.emission.read')
  getDashboard(): Promise<EsgDashboardDto> {
    return this.esgService.getDashboard();
  }

  @Get('emissions')
  @RequirePermission('esg.emission.read')
  listEmissions(
    @Query('period') period?: string,
    @Query('scope') scope?: string,
  ): Promise<EsgEmissionEntryDto[]> {
    return this.esgService.listEmissions({ period, scope });
  }

  @Post('emissions')
  @RequirePermission('esg.emission.create')
  createEmission(@Body() body: unknown): Promise<EsgEmissionEntryDto> {
    const parsed = CreateEsgEmissionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.esgService.createEmission(parsed.data);
  }

  @Post('extract-from-accounting')
  @RequirePermission('esg.emission.create')
  extractFromAccounting(): Promise<{ createdCount: number }> {
    return this.esgService.extractFromAccountingBills();
  }

  @Get('metrics')
  @RequirePermission('esg.emission.read')
  listMetrics(): Promise<EsgMetricDto[]> {
    return this.esgService.listMetrics();
  }

  @Post('metrics')
  @RequirePermission('esg.emission.create')
  createMetric(@Body() body: unknown): Promise<EsgMetricDto> {
    const parsed = CreateEsgMetricSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.esgService.createMetric(parsed.data);
  }
}
