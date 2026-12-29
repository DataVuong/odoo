import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import {
  CreateEcoSchema,
  EcoStageSchema,
  type MrpEcoDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { PlmService } from './plm.service';

@RequireModule('plm')
@Controller('plm')
export class PlmController {
  constructor(private readonly plmService: PlmService) {}

  @Get('ecos')
  @RequirePermission('plm.mrp_eco.read')
  listEcos(): Promise<MrpEcoDto[]> {
    return this.plmService.listEcos();
  }

  @Post('ecos')
  @RequirePermission('plm.mrp_eco.create')
  createEco(@Body() body: unknown): Promise<MrpEcoDto> {
    const parsed = CreateEcoSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.plmService.createEco(parsed.data);
  }

  @Post('ecos/:id/move-stage')
  @RequirePermission('plm.mrp_eco.write')
  moveStage(
    @Param('id') id: string,
    @Body() body: { stage: string },
  ): Promise<MrpEcoDto> {
    const parsed = EcoStageSchema.safeParse(body?.stage);
    if (!parsed.success) throw new BadRequestException('Invalid ECO stage');
    return this.plmService.moveStage(id, parsed.data);
  }

  @Post('ecos/:id/apply')
  @RequirePermission('plm.mrp_eco.write')
  applyEco(@Param('id') id: string) {
    return this.plmService.applyEco(id);
  }
}
