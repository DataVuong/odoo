import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateQualityPointSchema,
  EvaluateQualityCheckSchema,
  QualityAlertStageSchema,
  type QualityAlertDto,
  type QualityCheckDto,
  type QualityPointDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { QualityService } from './quality.service';

@RequireModule('quality')
@Controller('quality')
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  @Get('points')
  @RequirePermission('quality.quality_check.read')
  listPoints(): Promise<QualityPointDto[]> {
    return this.qualityService.listPoints();
  }

  @Post('points')
  @RequirePermission('quality.quality_check.create')
  createPoint(@Body() body: unknown): Promise<QualityPointDto> {
    const parsed = CreateQualityPointSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.qualityService.createPoint(parsed.data);
  }

  @Get('checks')
  @RequirePermission('quality.quality_check.read')
  listChecks(
    @Query('state') state?: string,
    @Query('pickingId') pickingId?: string,
    @Query('productionId') productionId?: string,
  ): Promise<QualityCheckDto[]> {
    return this.qualityService.listChecks({ state, pickingId, productionId });
  }

  @Post('checks/:id/evaluate')
  @RequirePermission('quality.quality_check.write')
  evaluateCheck(@Param('id') id: string, @Body() body: unknown) {
    const parsed = EvaluateQualityCheckSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.qualityService.evaluateCheck(id, parsed.data);
  }

  @Get('alerts')
  @RequirePermission('quality.quality_check.read')
  listAlerts(): Promise<QualityAlertDto[]> {
    return this.qualityService.listAlerts();
  }

  @Post('alerts/:id/move-stage')
  @RequirePermission('quality.quality_check.write')
  moveAlertStage(
    @Param('id') id: string,
    @Body()
    body: { stage: string; rootCause?: string; correctiveAction?: string },
  ): Promise<QualityAlertDto> {
    const parsed = QualityAlertStageSchema.safeParse(body?.stage);
    if (!parsed.success) throw new BadRequestException('Invalid alert stage');
    return this.qualityService.updateAlertStage(id, {
      stage: parsed.data,
      rootCause: body.rootCause,
      correctiveAction: body.correctiveAction,
    });
  }
}
