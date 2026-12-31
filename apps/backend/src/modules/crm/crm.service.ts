import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateCrmLeadInput,
  CreateCrmLostReasonInput,
  CreateCrmStageInput,
  CreateCrmTeamInput,
  TeamDetails,
  CrmAssigneeDto,
  CrmLeadDto,
  CrmForecastColumn,
  CrmLeadState,
  CrmLeadType,
  CrmLostReasonDto,
  CrmStageDto,
  CrmTeamDto,
  MarkCrmLeadLostInput,
  MoveCrmLeadStageInput,
  UpdateCrmLeadInput,
  UpdateCrmStageInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { CreateCrmLeadSchema } from '@erp/shared';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
  ) {}

  async previewImport(fileName: string, content: string) {
    if (content.length > 7_000_000) throw new BadRequestException('Tệp tối đa 5 MB.');
    const buffer = Buffer.from(content, 'base64');
    const workbook = new ExcelJS.Workbook();
    try {
      if (/\.xlsx$/i.test(fileName)) await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
      else if (/\.csv$/i.test(fileName)) await workbook.csv.read(Readable.from([buffer]));
      else throw new BadRequestException('Chỉ hỗ trợ CSV và XLSX.');
    } catch { throw new BadRequestException('Không đọc được tệp CSV hoặc XLSX.'); }
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount > 1001) throw new BadRequestException('Tệp cần có tối đa 1000 dòng dữ liệu.');
    const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
    const headers = sheet.getRow(1).values as unknown[];
    const fields = headers.map((v) => {
      const key = normalize(String(v ?? ''));
      return ({ name: 'name', ten: 'name', tencohoi: 'name', tenlead: 'name' } as Record<string, string>)[key] ?? ({
        contactname: 'contactName', khachhang: 'contactName', lienhe: 'contactName',
        email: 'email', emaillienhe: 'email', phone: 'phone', sodienthoai: 'phone',
        expectedrevenue: 'expectedRevenue', doanhthu: 'expectedRevenue', doanhthukivong: 'expectedRevenue',
        probability: 'probability', xacsuat: 'probability', priority: 'priority', uutien: 'priority',
        expectedclosing: 'expectedClosing', ngaydong: 'expectedClosing', ngaydongdukien: 'expectedClosing',
      } as Record<string, string>)[key];
    });
    if (!fields.includes('name')) throw new BadRequestException('Thiếu cột Tên cơ hội hoặc name.');
    const rows: unknown[] = [];
    const errors: { row: number; message: string }[] = [];
    for (let i = 2; i <= sheet.rowCount; i++) {
      const row = sheet.getRow(i);
      if (!row.hasValues) continue;
      const data: Record<string, unknown> = {};
      fields.forEach((field, col) => {
        if (!field) return;
        const value = row.getCell(col).text.trim();
        if (!value) return;
        if (['expectedRevenue', 'probability', 'priority'].includes(field)) data[field] = Number(value.replace(/,/g, ''));
        else if (field === 'expectedClosing') {
          const date = new Date(value);
          data[field] = Number.isNaN(date.getTime()) ? value : date.toISOString();
        } else data[field] = value;
      });
      const parsed = CreateCrmLeadSchema.safeParse(data);
      if (parsed.success) rows.push(parsed.data);
      else errors.push({ row: i, message: parsed.error.issues.map((issue) => issue.message).join('; ') });
    }
    return { rows, errors };
  }

  async forecast(filters: {
    myOpportunities: boolean;
    upcomingClosing: boolean;
    search?: string;
    monthsCount: number;
  }): Promise<CrmForecastColumn[]> {
    const userId = this.requestContext.getUserId();
    if (filters.myOpportunities && !userId) return [];
    const rows = await this.listLeads({
      type: 'opportunity',
      search: filters.search,
      assigneeId: filters.myOpportunities ? userId : undefined,
      state: filters.upcomingClosing ? 'active' : undefined,
    });
    const now = new Date();
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const columns: CrmForecastColumn[] = [{ key: 'none', label: 'Không', total: 0, opportunities: [] }];
    for (let i = 0; i < filters.monthsCount; i++) {
      const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
      const key = month.toISOString().slice(0, 7);
      columns.push({ key, label: `tháng ${month.getUTCMonth() + 1} ${month.getUTCFullYear()}`, total: 0, opportunities: [] });
    }
    const byKey = new Map(columns.map((column) => [column.key, column]));
    for (const row of rows) {
      const date = row.expectedClosing ? new Date(row.expectedClosing) : null;
      if (filters.upcomingClosing && date && date.getTime() < today) continue;
      const column = byKey.get(date ? date.toISOString().slice(0, 7) : 'none');
      if (!column) continue;
      column.opportunities.push(row);
      column.total += row.weightedRevenue;
    }
    return columns;
  }

  async listStages(): Promise<CrmStageDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.crmStage.findMany({
      where: { companyId, isArchived: false },
      orderBy: { sequence: 'asc' },
    });
    return rows.map((s) => ({
      id: s.id,
      companyId: s.companyId,
      name: s.name,
      sequence: s.sequence,
      defaultProbability: s.defaultProbability,
      isWon: s.isWon,
      fold: s.fold,
      rottingDays: s.rottingDays,
      guidance: s.guidance,
      teamIds: s.teamIds,
      automation: s.automation as CrmStageDto['automation'],
    }));
  }

  async createStage(input: CreateCrmStageInput): Promise<CrmStageDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.crmStage.create({
      data: {
        companyId,
        name: input.name,
        sequence: input.sequence,
        defaultProbability: input.defaultProbability,
        isWon: input.isWon,
        fold: input.fold,
        rottingDays: input.rottingDays,
        guidance: input.guidance ?? null,
        teamIds: input.teamIds,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      sequence: row.sequence,
      defaultProbability: row.defaultProbability,
      isWon: row.isWon,
      fold: row.fold,
      rottingDays: row.rottingDays,
      guidance: row.guidance,
      teamIds: row.teamIds,
      automation: row.automation as CrmStageDto['automation'],
    };
  }

  async updateStage(id: string, input: UpdateCrmStageInput): Promise<CrmStageDto> {
    const companyId = this.requireCompanyId();
    const stage = await this.prisma.crmStage.findFirst({ where: { id, companyId, isArchived: false } });
    if (!stage) throw new NotFoundException('Không tìm thấy giai đoạn.');
    if (input.teamIds?.length) {
      const count = await this.prisma.crmTeam.count({ where: { companyId, id: { in: input.teamIds }, isArchived: false } });
      if (count !== new Set(input.teamIds).size) throw new BadRequestException('Đội ngũ không hợp lệ.');
    }
    const { applyProbabilityToExisting, ...stageData } = input;
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.crmStage.update({
        where: { id },
        data: { ...stageData, automation: stageData.automation as Prisma.InputJsonValue | undefined },
      });
      if (applyProbabilityToExisting && stageData.defaultProbability !== undefined) {
        await tx.crmLead.updateMany({
          where: { companyId, stageId: id, isArchived: false, state: 'active' },
          data: { probability: stageData.defaultProbability },
        });
      }
      return updated;
    });
    return { id: row.id, companyId, name: row.name, sequence: row.sequence, defaultProbability: row.defaultProbability,
      isWon: row.isWon, fold: row.fold, rottingDays: row.rottingDays, guidance: row.guidance, teamIds: row.teamIds, automation: row.automation as CrmStageDto['automation'] };
  }

  async deleteStage(id: string): Promise<{ id: string }> {
    const companyId = this.requireCompanyId();
    const stage = await this.prisma.crmStage.findFirst({ where: { id, companyId }, include: { _count: { select: { leads: true } } } });
    if (!stage) throw new NotFoundException('Không tìm thấy giai đoạn.');
    if (stage._count.leads) throw new BadRequestException('Giai đoạn còn cơ hội. Hãy chuyển các cơ hội trước khi xóa.');
    await this.prisma.crmStage.delete({ where: { id } });
    return { id };
  }

  async listTeams(): Promise<CrmTeamDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.crmTeam.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((t) => ({
      id: t.id,
      companyId: t.companyId,
      name: t.name,
      leaderId: t.leaderId,
      emailAlias: t.emailAlias,
      emailPolicy: t.emailPolicy,
      memberIds: t.memberIds,
    }));
  }

  async createTeam(input: CreateCrmTeamInput): Promise<CrmTeamDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.crmTeam.create({
      data: {
        companyId,
        name: input.name,
        leaderId: input.leaderId ?? null,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      leaderId: row.leaderId,
    };
  }

  async updateTeam(id: string, input: TeamDetails) {
    const companyId = this.requireCompanyId();
    const where = { id, companyId, isArchived: false };
    const before = await this.prisma.crmTeam.findFirst({ where });
    if (!before) throw new NotFoundException('Không tìm thấy bộ phận.');
    const ids = new Set((await this.listTeamMembers()).map(u => u.id));
    const members = new Set(input.memberIds);
    if (input.leaderId) members.add(input.leaderId);
    if ([...members].some(key => !ids.has(key))) throw new BadRequestException('Thành viên không hợp lệ.');
    const after = await this.prisma.crmTeam.update({
      where, data: { ...input, memberIds: [...members] },
    });
    const authorId = this.requestContext.getUserId();
    if (authorId) await this.chatter.trackFieldChanges({
      companyId, authorId, resModel: 'crm.team', resId: id, before, after,
      trackedFields: ['name', 'leaderId', 'emailAlias', 'emailPolicy', 'memberIds'],
    });
    return after;
  }

  async listLostReasons(): Promise<CrmLostReasonDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.crmLostReason.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      name: r.name,
    }));
  }

  async updateLostReason(
    id: string,
    input: CreateCrmLostReasonInput,
  ): Promise<CrmLostReasonDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.crmLostReason.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy lý do không đạt.');
    const trimmed = input.name.trim();
    if (trimmed !== existing.name) {
      const dup = await this.prisma.crmLostReason.findFirst({
        where: { companyId, name: trimmed, id: { not: id } },
      });
      if (dup) throw new BadRequestException(`Lý do "${trimmed}" đã tồn tại.`);
    }
    const row = await this.prisma.crmLostReason.update({
      where: { id },
      data: { name: trimmed },
    });
    return { id: row.id, companyId: row.companyId, name: row.name };
  }

  async deleteLostReason(id: string): Promise<{ id: string }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.crmLostReason.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy lý do không đạt.');
    await this.prisma.crmLostReason.update({
      where: { id },
      data: { isArchived: true },
    });
    return { id };
  }

  async listAssignees(): Promise<CrmAssigneeDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.userCompany.findMany({
      where: {
        companyId,
        user: { isActive: true, isArchived: false },
      },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
      },
      orderBy: { user: { fullName: 'asc' } },
    });
    return rows.map((r) => r.user);
  }

  async listTeamMembers(): Promise<CrmAssigneeDto[]> {
    const companyId = this.requireCompanyId();
    const [users, employees] = await Promise.all([
      this.prisma.userCompany.findMany({
        where: { companyId, user: { isActive: true, isArchived: false } },
        include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true } } },
      }),
      this.prisma.resPartner.findMany({
        where: { companyId, isEmployee: true, isArchived: false },
        select: { id: true, name: true, email: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    const result: CrmAssigneeDto[] = users.map(row => row.user);
    const existing = new Set(result.map(row => row.id));
    for (const employee of employees) {
      if (!existing.has(employee.id)) result.push({ id: employee.id, fullName: employee.name, email: employee.email ?? '', avatarUrl: null });
    }
    return result.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }

  async createLostReason(
    input: CreateCrmLostReasonInput,
  ): Promise<CrmLostReasonDto> {
    const companyId = this.requireCompanyId();
    const name = input.name.trim();
    const existing = await this.prisma.crmLostReason.findUnique({
      where: { companyId_name: { companyId, name } },
    });
    if (existing && !existing.isArchived) {
      throw new BadRequestException(`Lý do "${name}" đã tồn tại.`);
    }
    const row = existing
      ? await this.prisma.crmLostReason.update({
          where: { id: existing.id },
          data: { isArchived: false },
        })
      : await this.prisma.crmLostReason.create({
          data: { companyId, name },
        });
    return { id: row.id, companyId: row.companyId, name: row.name };
  }

  async listLeads(filters: {
    search?: string;
    type?: string;
    state?: string;
    stageId?: string;
    teamId?: string;
    assigneeId?: string;
  }): Promise<CrmLeadDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.crmLead.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.state ? { state: filters.state } : {}),
        ...(filters.stageId ? { stageId: filters.stageId } : {}),
        ...(filters.teamId ? { teamId: filters.teamId } : {}),
        ...(filters.assigneeId ? { assigneeId: filters.assigneeId } : {}),
        ...(filters.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                {
                  contactName: {
                    contains: filters.search,
                    mode: 'insensitive',
                  },
                },
                { email: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        stage: { select: { name: true } },
        _count: { select: { saleOrders: true } },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((r) => this.toLeadDto(r));
  }

  async getLeadById(id: string): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
      include: {
        stage: { select: { name: true } },
        _count: { select: { saleOrders: true } },
      },
    });
    if (!row) {
      throw new NotFoundException(`CRM Lead ${id} not found`);
    }
    return this.toLeadDto(row);
  }

  async archivedLeads(): Promise<CrmLeadDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.crmLead.findMany({
      where: { companyId, isArchived: true },
      include: { stage: { select: { name: true } }, _count: { select: { saleOrders: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((row) => this.toLeadDto(row));
  }

  async deleteArchivedLead(id: string, includeHistory = false): Promise<{ id: string }> {
    const companyId = this.requireCompanyId();
    return this.prisma.$transaction(async (tx) => {
      const lead = await tx.crmLead.findFirst({
        where: { id, companyId, isArchived: true },
        include: { _count: { select: { saleOrders: true } } },
      });
      if (!lead) throw new NotFoundException('Không tìm thấy cơ hội đã lưu trữ.');
      const [messages, activities] = await Promise.all([
        tx.mailMessage.count({ where: { companyId, resModel: 'crm.lead', resId: id } }),
        tx.mailActivity.count({ where: { companyId, resModel: 'crm.lead', resId: id } }),
      ]);
      const attachments = await tx.irAttachment.count({ where: { companyId, resModel: 'crm.lead', resId: id } });
      if (lead._count.saleOrders || attachments) {
        throw new BadRequestException('Cơ hội có báo giá hoặc tệp đính kèm liên quan nên chưa thể xóa vĩnh viễn.');
      }
      if ((messages || activities) && !includeHistory) throw new BadRequestException('Hãy xác nhận xóa cả lịch sử trao đổi và hoạt động.');
      if (includeHistory) {
        const linkedAttachments = await tx.irAttachment.count({ where: { companyId, message: { resModel: 'crm.lead', resId: id } } });
        if (linkedAttachments) throw new BadRequestException('Lịch sử có tệp đính kèm nên chưa thể xóa vĩnh viễn.');
        await tx.mailActivity.deleteMany({ where: { companyId, resModel: 'crm.lead', resId: id } });
        await tx.mailMessage.deleteMany({ where: { companyId, resModel: 'crm.lead', resId: id } });
      }
      await tx.crmLead.delete({ where: { id } });
      return { id };
    });
  }

  async createLead(input: CreateCrmLeadInput): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    let stageId = input.stageId ?? null;
    let probability = input.probability ?? 10;

    if (!stageId) {
      const firstStage = await this.prisma.crmStage.findFirst({
        where: { companyId, isArchived: false },
        orderBy: { sequence: 'asc' },
      });
      if (firstStage) {
        stageId = firstStage.id;
        if (input.probability === undefined) {
          probability = firstStage.defaultProbability;
        }
      }
    } else if (input.probability === undefined) {
      const stage = await this.prisma.crmStage.findFirst({
        where: { id: stageId, companyId },
      });
      if (stage) {
        probability = stage.defaultProbability;
      }
    }

    const created = await this.prisma.crmLead.create({
      data: {
        companyId,
        name: input.name,
        type: input.type,
        state: 'active',
        stageId,
        teamId: input.teamId ?? null,
        assigneeId: input.assigneeId ?? userId ?? null,
        partnerId: input.partnerId ?? null,
        contactName: input.contactName ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        expectedRevenue: input.expectedRevenue,
        expectedClosing: input.expectedClosing ? new Date(input.expectedClosing) : null,
        probability,
        priority: input.priority,
        description: input.description ?? null,
        tags: input.tags,
        customFields: input.customFields as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
      include: {
        stage: { select: { name: true } },
        _count: { select: { saleOrders: true } },
      },
    });

    return this.toLeadDto(created);
  }

  async updateLead(id: string, input: UpdateCrmLeadInput): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
      include: { stage: { select: { name: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`CRM Lead ${id} not found`);
    }

    const updated = await this.prisma.crmLead.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.stageId !== undefined ? { stageId: input.stageId } : {}),
        ...(input.stageId !== undefined && input.stageId !== existing.stageId
          ? { stageChangedAt: new Date() }
          : {}),
        ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
        ...(input.assigneeId !== undefined
          ? { assigneeId: input.assigneeId }
          : {}),
        ...(input.partnerId !== undefined
          ? { partnerId: input.partnerId }
          : {}),
        ...(input.contactName !== undefined
          ? { contactName: input.contactName }
          : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.expectedRevenue !== undefined
          ? { expectedRevenue: input.expectedRevenue }
          : {}),
        ...(input.expectedClosing !== undefined
          ? { expectedClosing: input.expectedClosing ? new Date(input.expectedClosing) : null }
          : {}),
        ...(input.probability !== undefined
          ? { probability: input.probability }
          : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.customFields !== undefined
          ? { customFields: input.customFields as Prisma.InputJsonValue }
          : {}),
        updatedBy: userId ?? null,
      },
      include: {
        stage: { select: { name: true } },
        _count: { select: { saleOrders: true } },
      },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'crm.lead',
        resId: id,
        before: {
          stageName: existing.stage?.name ?? null,
          expectedRevenue: existing.expectedRevenue,
          state: existing.state,
        },
        after: {
          stageName: updated.stage?.name ?? null,
          expectedRevenue: updated.expectedRevenue,
          state: updated.state,
        },
        trackedFields: ['stageName', 'expectedRevenue', 'state'],
      });
    }

    return this.toLeadDto(updated);
  }

  async moveStage(
    id: string,
    input: MoveCrmLeadStageInput,
  ): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const [existing, stage] = await Promise.all([
      this.prisma.crmLead.findFirst({
        where: { id, companyId, isArchived: false },
        include: { stage: { select: { name: true } } },
      }),
      this.prisma.crmStage.findFirst({
        where: { id: input.stageId, companyId, isArchived: false },
      }),
    ]);

    if (!existing) throw new NotFoundException(`CRM Lead ${id} not found`);
    if (!stage) throw new NotFoundException(`CRM Stage ${input.stageId} not found`);
    if (stage.teamIds.length && (!existing.teamId || !stage.teamIds.includes(existing.teamId))) {
      throw new BadRequestException('Giai đoạn không dành cho đội ngũ của cơ hội.');
    }

    const probability =
      input.probability !== undefined
        ? input.probability
        : stage.defaultProbability;
    const state = stage.isWon ? 'won' : 'active';

    const automation = stage.automation as CrmStageDto['automation'];
    const entering = existing.stageId !== stage.id;
    if (entering && automation?.assigneeId) {
      const member = await this.prisma.userCompany.findUnique({ where: { userId_companyId: { userId: automation.assigneeId, companyId } } });
      if (!member) throw new BadRequestException('Người phụ trách không thuộc công ty.');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.crmLead.update({
        where: { id },
        data: { stageId: stage.id, probability, state, updatedBy: userId ?? null,
          ...(entering ? { stageChangedAt: new Date() } : {}),
          ...(entering && automation?.assigneeId ? { assigneeId: automation.assigneeId } : {}) },
        include: { stage: { select: { name: true } }, _count: { select: { saleOrders: true } } },
      });
      const assigneeId = automation?.assigneeId ?? existing.assigneeId ?? userId;
      if (entering && automation?.activitySummary && assigneeId && userId) {
        await tx.mailActivity.create({ data: {
          companyId, resModel: 'crm.lead', resId: id, activityType: 'todo', summary: automation.activitySummary,
          dueDate: new Date(Date.now() + (automation.activityDays ?? 0) * 86400000), assigneeId, createdBy: userId,
        } });
      }
      return result;
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'crm.lead',
        resId: id,
        before: {
          stageName: existing.stage?.name ?? null,
          state: existing.state,
        },
        after: {
          stageName: updated.stage?.name ?? null,
          state: updated.state,
        },
        trackedFields: ['stageName', 'state'],
      });
    }

    return this.toLeadDto(updated);
  }

  async markWon(id: string): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
      include: { stage: { select: { name: true } } },
    });
    if (!existing) throw new NotFoundException(`CRM Lead ${id} not found`);

    const wonStage = await this.prisma.crmStage.findFirst({
      where: { companyId, isWon: true, isArchived: false },
    });

    const updated = await this.prisma.crmLead.update({
      where: { id },
      data: {
        state: 'won',
        probability: 100,
        ...(wonStage ? { stageId: wonStage.id } : {}),
        updatedBy: userId ?? null,
      },
      include: {
        stage: { select: { name: true } },
        _count: { select: { saleOrders: true } },
      },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'crm.lead',
        resId: id,
        before: {
          stageName: existing.stage?.name ?? null,
          state: existing.state,
        },
        after: {
          stageName: updated.stage?.name ?? null,
          state: updated.state,
        },
        trackedFields: ['stageName', 'state'],
      });
    }

    return this.toLeadDto(updated);
  }

  async markLost(id: string, input: MarkCrmLeadLostInput): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lostReason: { select: { name: true } } },
    });
    if (!existing) throw new NotFoundException(`CRM Lead ${id} not found`);

    const updated = await this.prisma.crmLead.update({
      where: { id },
      data: {
        state: 'lost',
        probability: 0,
        lostReasonId: input.lostReasonId ?? null,
        lostNote: input.lostNote ?? null,
        updatedBy: userId ?? null,
      },
      include: {
        stage: { select: { name: true } },
        lostReason: { select: { name: true } },
        _count: { select: { saleOrders: true } },
      },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'crm.lead',
        resId: id,
        before: {
          state: existing.state,
          lostReasonName: existing.lostReason?.name ?? null,
        },
        after: {
          state: updated.state,
          lostReasonName: updated.lostReason?.name ?? null,
        },
        trackedFields: ['state', 'lostReasonName'],
      });
    }

    return this.toLeadDto(updated);
  }

  async archiveLead(id: string): Promise<{ id: string; isArchived: boolean }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`CRM Lead ${id} not found`);
    await this.prisma.crmLead.update({
      where: { id },
      data: { isArchived: true },
    });
    return { id, isArchived: true };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }

  private toLeadDto(row: {
    id: string;
    companyId: string;
    name: string;
    type: string;
    state: string;
    stageId: string | null;
    stage?: { name: string } | null;
    teamId: string | null;
    assigneeId: string | null;
    partnerId: string | null;
    contactName: string | null;
    email: string | null;
    phone: string | null;
    expectedRevenue: number;
    expectedClosing: Date | null;
    probability: number;
    priority: number;
    lostReasonId: string | null;
    lostNote: string | null;
    description: string | null;
    tags: string[];
    customFields: Prisma.JsonValue;
    isArchived: boolean;
    stageChangedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
    _count?: { saleOrders: number };
  }): CrmLeadDto {
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      type: row.type as CrmLeadType,
      state: row.state as CrmLeadState,
      stageId: row.stageId,
      stageName: row.stage?.name ?? null,
      teamId: row.teamId,
      assigneeId: row.assigneeId,
      partnerId: row.partnerId,
      contactName: row.contactName,
      email: row.email,
      phone: row.phone,
      expectedRevenue: row.expectedRevenue,
      expectedClosing: row.expectedClosing?.toISOString() ?? null,
      probability: row.probability,
      weightedRevenue: Math.round((row.expectedRevenue * row.probability) / 100),
      priority: row.priority,
      lostReasonId: row.lostReasonId,
      lostNote: row.lostNote,
      description: row.description,
      tags: row.tags,
      quotationCount: row._count?.saleOrders ?? 0,
      customFields: (row.customFields as Record<string, unknown>) ?? {},
      isArchived: row.isArchived,
      stageChangedAt: row.stageChangedAt?.toISOString() ?? row.updatedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
