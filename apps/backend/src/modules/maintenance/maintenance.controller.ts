import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import {
  CreateEquipmentSchema,
  CreateMaintenanceRequestSchema,
  MaintenanceStageSchema,
  type MaintenanceEquipmentDto,
  type MaintenanceRequestDto,
  type MaintenanceStatsDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { MaintenanceService } from './maintenance.service';

@RequireModule('maintenance')
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get('stats')
  @RequirePermission('maintenance.request.read')
  getStats(): Promise<MaintenanceStatsDto> {
    return this.maintenanceService.getStats();
  }

  @Get('equipments')
  @RequirePermission('maintenance.request.read')
  listEquipments(): Promise<MaintenanceEquipmentDto[]> {
    return this.maintenanceService.listEquipments();
  }

  @Post('equipments')
  @RequirePermission('maintenance.request.create')
  createEquipment(@Body() body: unknown): Promise<MaintenanceEquipmentDto> {
    const parsed = CreateEquipmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.maintenanceService.createEquipment(parsed.data);
  }

  @Get('requests')
  @RequirePermission('maintenance.request.read')
  listRequests(): Promise<MaintenanceRequestDto[]> {
    return this.maintenanceService.listRequests();
  }

  @Post('requests')
  @RequirePermission('maintenance.request.create')
  createRequest(@Body() body: unknown): Promise<MaintenanceRequestDto> {
    const parsed = CreateMaintenanceRequestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.maintenanceService.createRequest(parsed.data);
  }

  @Post('requests/:id/move-stage')
  @RequirePermission('maintenance.request.write')
  moveStage(
    @Param('id') id: string,
    @Body() body: { stage: string },
  ): Promise<MaintenanceRequestDto> {
    const parsed = MaintenanceStageSchema.safeParse(body?.stage);
    if (!parsed.success) throw new BadRequestException('Invalid stage');
    return this.maintenanceService.moveStage(id, parsed.data);
  }

  @Post('schedule-preventive')
  @RequirePermission('maintenance.request.create')
  schedulePreventive(): Promise<{ createdCount: number }> {
    return this.maintenanceService.schedulePreventiveForAll();
  }
}
