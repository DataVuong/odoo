import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateCrmLeadSchema,
  CreateCrmLostReasonSchema,
  CreateCrmStageSchema,
  CreateCrmTeamSchema,
  MarkCrmLeadLostSchema,
  MoveCrmLeadStageSchema,
  UpdateCrmLeadSchema,
  type CrmLeadDto,
  type CrmLostReasonDto,
  type CrmStageDto,
  type CrmTeamDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { CrmService } from './crm.service';

@RequireModule('crm')
@Controller('crm')
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Get('stages')
  @RequirePermission('crm.crm_lead.read')
  listStages(): Promise<CrmStageDto[]> {
    return this.crmService.listStages();
  }

  @Post('stages')
  @RequirePermission('crm.crm_lead.write')
  createStage(@Body() body: unknown): Promise<CrmStageDto> {
    const parsed = CreateCrmStageSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.createStage(parsed.data);
  }

  @Get('teams')
  @RequirePermission('crm.crm_lead.read')
  listTeams(): Promise<CrmTeamDto[]> {
    return this.crmService.listTeams();
  }

  @Post('teams')
  @RequirePermission('crm.crm_lead.write')
  createTeam(@Body() body: unknown): Promise<CrmTeamDto> {
    const parsed = CreateCrmTeamSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.createTeam(parsed.data);
  }

  @Get('lost-reasons')
  @RequirePermission('crm.crm_lead.read')
  listLostReasons(): Promise<CrmLostReasonDto[]> {
    return this.crmService.listLostReasons();
  }

  @Post('lost-reasons')
  @RequirePermission('crm.crm_lead.write')
  createLostReason(@Body() body: unknown): Promise<CrmLostReasonDto> {
    const parsed = CreateCrmLostReasonSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.createLostReason(parsed.data);
  }

  @Get('leads')
  @RequirePermission('crm.crm_lead.read')
  listLeads(
    @Query('search') search?: string,
    @Query('type') type?: string,
    @Query('state') state?: string,
    @Query('stageId') stageId?: string,
    @Query('teamId') teamId?: string,
    @Query('assigneeId') assigneeId?: string,
  ): Promise<CrmLeadDto[]> {
    return this.crmService.listLeads({
      search,
      type,
      state,
      stageId,
      teamId,
      assigneeId,
    });
  }

  @Get('leads/:id')
  @RequirePermission('crm.crm_lead.read')
  getLeadById(@Param('id') id: string): Promise<CrmLeadDto> {
    return this.crmService.getLeadById(id);
  }

  @Post('leads')
  @RequirePermission('crm.crm_lead.create')
  createLead(@Body() body: unknown): Promise<CrmLeadDto> {
    const parsed = CreateCrmLeadSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.createLead(parsed.data);
  }

  @Patch('leads/:id')
  @RequirePermission('crm.crm_lead.write')
  updateLead(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<CrmLeadDto> {
    const parsed = UpdateCrmLeadSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.updateLead(id, parsed.data);
  }

  @Post('leads/:id/move-stage')
  @RequirePermission('crm.crm_lead.write')
  moveStage(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<CrmLeadDto> {
    const parsed = MoveCrmLeadStageSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.moveStage(id, parsed.data);
  }

  @Post('leads/:id/won')
  @RequirePermission('crm.crm_lead.write')
  markWon(@Param('id') id: string): Promise<CrmLeadDto> {
    return this.crmService.markWon(id);
  }

  @Post('leads/:id/lost')
  @RequirePermission('crm.crm_lead.write')
  markLost(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<CrmLeadDto> {
    const parsed = MarkCrmLeadLostSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.markLost(id, parsed.data);
  }

  @Delete('leads/:id')
  @RequirePermission('crm.crm_lead.delete')
  archiveLead(
    @Param('id') id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    return this.crmService.archiveLead(id);
  }
}
