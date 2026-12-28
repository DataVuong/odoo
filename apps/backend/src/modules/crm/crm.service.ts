import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateCrmLeadInput,
  CreateCrmLostReasonInput,
  CreateCrmStageInput,
  CreateCrmTeamInput,
  CrmLeadDto,
  CrmLeadState,
  CrmLeadType,
  CrmLostReasonDto,
  CrmStageDto,
  CrmTeamDto,
  MarkCrmLeadLostInput,
  MoveCrmLeadStageInput,
  UpdateCrmLeadInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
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
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      sequence: row.sequence,
      defaultProbability: row.defaultProbability,
      isWon: row.isWon,
    };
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

  async createLostReason(
    input: CreateCrmLostReasonInput,
  ): Promise<CrmLostReasonDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.crmLostReason.create({
      data: { companyId, name: input.name },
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
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['stageId', 'expectedRevenue', 'probability', 'state'],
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
      }),
      this.prisma.crmStage.findFirst({
        where: { id: input.stageId, companyId, isArchived: false },
      }),
    ]);

    if (!existing) throw new NotFoundException(`CRM Lead ${id} not found`);
    if (!stage) throw new NotFoundException(`CRM Stage ${input.stageId} not found`);

    const probability =
      input.probability !== undefined
        ? input.probability
        : stage.defaultProbability;
    const state = stage.isWon ? 'won' : 'active';

    const updated = await this.prisma.crmLead.update({
      where: { id },
      data: {
        stageId: stage.id,
        probability,
        state,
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
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['stageId', 'probability', 'state'],
      });
    }

    return this.toLeadDto(updated);
  }

  async markWon(id: string): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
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
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['stageId', 'probability', 'state'],
      });
    }

    return this.toLeadDto(updated);
  }

  async markLost(id: string, input: MarkCrmLeadLostInput): Promise<CrmLeadDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.crmLead.findFirst({
      where: { id, companyId, isArchived: false },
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
        _count: { select: { saleOrders: true } },
      },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'crm.lead',
        resId: id,
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['state', 'probability', 'lostReasonId'],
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
    probability: number;
    priority: number;
    lostReasonId: string | null;
    lostNote: string | null;
    description: string | null;
    tags: string[];
    customFields: Prisma.JsonValue;
    isArchived: boolean;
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
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
