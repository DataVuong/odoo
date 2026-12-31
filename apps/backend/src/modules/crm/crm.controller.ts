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
  TeamDetailsSchema,
  MarkCrmLeadLostSchema,
  MoveCrmLeadStageSchema,
  UpdateCrmLeadSchema,
  UpdateCrmStageSchema,
  type CrmLeadDto,
  type CrmAssigneeDto,
  type CrmForecastColumn,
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

  @Get('forecast')
  @RequirePermission('crm.crm_lead.read')
  forecast(
    @Query('myOpportunities') mine?: string,
    @Query('upcomingClosing') upcoming?: string,
    @Query('search') search?: string,
    @Query('monthsCount') months?: string,
  ): Promise<CrmForecastColumn[]> {
    if ((mine && !['true', 'false'].includes(mine)) || (upcoming && !['true', 'false'].includes(upcoming))) {
      throw new BadRequestException('Invalid boolean filter');
    }
    const count = months === undefined ? 4 : Number(months);
    if (!Number.isInteger(count) || count < 1 || count > 12) throw new BadRequestException('monthsCount must be 1–12');
    return this.crmService.forecast({ myOpportunities: mine === 'true', upcomingClosing: upcoming === 'true', search: search?.trim(), monthsCount: count });
  }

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

  @Patch('stages/:id')
  @RequirePermission('crm.crm_lead.write')
  updateStage(@Param('id') id: string, @Body() body: unknown): Promise<CrmStageDto> {
    const parsed = UpdateCrmStageSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.updateStage(id, parsed.data);
  }

  @Delete('stages/:id')
  @RequirePermission('crm.crm_lead.write')
  deleteStage(@Param('id') id: string): Promise<{ id: string }> {
    return this.crmService.deleteStage(id);
  }

  @Get('teams')
  @RequirePermission('crm.crm_lead.read')
  listTeams(): Promise<CrmTeamDto[]> {
    return this.crmService.listTeams();
  }

  @Get('assignees')
  @RequirePermission('crm.crm_lead.read')
  listAssignees(): Promise<CrmAssigneeDto[]> {
    return this.crmService.listAssignees();
  }

  @Get('team-members')
  @RequirePermission('crm.crm_lead.read')
  listTeamMembers(): Promise<CrmAssigneeDto[]> {
    return this.crmService.listTeamMembers();
  }

  @Post('teams')
  @RequirePermission('crm.crm_lead.write')
  createTeam(@Body() body: unknown): Promise<CrmTeamDto> {
    const parsed = CreateCrmTeamSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.createTeam(parsed.data);
  }

  @Patch('teams/:id')
  @RequirePermission('crm.crm_lead.write')
  updateTeam(@Param('id') id: string, @Body() body: unknown) {
    const parsed = TeamDetailsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Thông tin bộ phận không hợp lệ.');
    return this.crmService.updateTeam(id, parsed.data);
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

  @Patch('lost-reasons/:id')
  @RequirePermission('crm.crm_lead.write')
  updateLostReason(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<CrmLostReasonDto> {
    const parsed = CreateCrmLostReasonSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.crmService.updateLostReason(id, parsed.data);
  }

  @Delete('lost-reasons/:id')
  @RequirePermission('crm.crm_lead.write')
  deleteLostReason(@Param('id') id: string): Promise<{ id: string }> {
    return this.crmService.deleteLostReason(id);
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

  @Get('leads/archived')
  @RequirePermission('crm.crm_lead.read')
  archivedLeads(): Promise<CrmLeadDto[]> {
    return this.crmService.archivedLeads();
  }

  @Delete('leads/archived/:id')
  @RequirePermission('crm.crm_lead.delete')
  deleteArchivedLead(@Param('id') id: string, @Query('includeHistory') includeHistory?: string): Promise<{ id: string }> {
    return this.crmService.deleteArchivedLead(id, includeHistory === 'true');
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

  @Post('import/preview')
  @RequirePermission('crm.crm_lead.create')
  previewImport(@Body() body: { fileName?: string; content?: string }) {
    if (!body?.fileName || !body.content) throw new BadRequestException('Thiếu tệp nhập.');
    return this.crmService.previewImport(body.fileName, body.content);
  }

  @Post('import')
  @RequirePermission('crm.crm_lead.create')
  async importLeads(@Body() body: unknown) {
    if (!Array.isArray(body) || !body.length || body.length > 1000) throw new BadRequestException('Số dòng không hợp lệ.');
    const rows = body.map((row) => CreateCrmLeadSchema.safeParse(row));
    if (rows.some((row) => !row.success)) throw new BadRequestException('Có dòng dữ liệu không hợp lệ.');
    for (const row of rows) if (row.success) await this.crmService.createLead(row.data);
    return { imported: rows.length };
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
