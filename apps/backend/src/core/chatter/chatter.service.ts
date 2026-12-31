import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateMailActivityInput,
  CreateMailActivityTypeInput,
  CreateMailMessageInput,
  FieldChangeDiff,
  MailActivityDto,
  MailActivityTypeDto,
  MailMessageDto,
  UpdateMailActivityInput,
  UpdateMailActivityTypeInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { RequestContextService } from '../context/request-context.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChatterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listMessages(
    resModel: string,
    resId: string,
    companyId?: string,
  ): Promise<MailMessageDto[]> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const messages = await this.prisma.mailMessage.findMany({
      where: { companyId: targetCompanyId, resModel, resId },
      include: {
        author: { select: { id: true, fullName: true } },
        attachments: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return messages.map((m) => this.toMessageDto(m));
  }

  async createMessage(
    input: CreateMailMessageInput,
    authorId?: string,
    companyId?: string,
  ): Promise<MailMessageDto> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const targetAuthorId = this.requireUserId(authorId);

    const created = await this.prisma.mailMessage.create({
      data: {
        companyId: targetCompanyId,
        resModel: input.resModel,
        resId: input.resId,
        messageType: input.messageType,
        body: input.body,
        authorId: targetAuthorId,
        ...(input.attachmentIds?.length
          ? {
              attachments: {
                connect: input.attachmentIds.map((id) => ({ id })),
              },
            }
          : {}),
      },
      include: {
        author: { select: { id: true, fullName: true } },
        attachments: true,
      },
    });

    return this.toMessageDto(created);
  }

  async logSystemNote(params: {
    resModel: string;
    resId: string;
    body: string;
    authorId?: string;
    companyId?: string;
  }): Promise<MailMessageDto | null> {
    const targetCompanyId = params.companyId ?? this.requestContext.getCompanyId();
    const targetAuthorId = params.authorId ?? this.requestContext.getUserId();
    if (!targetCompanyId || !targetAuthorId) return null;

    return this.createMessage(
      {
        resModel: params.resModel,
        resId: params.resId,
        messageType: 'system_tracking',
        body: params.body,
        attachmentIds: [],
      },
      targetAuthorId,
      targetCompanyId,
    );
  }

  async trackFieldChanges(params: {
    companyId?: string;
    authorId?: string;
    resModel: string;
    resId: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
    trackedFields: string[];
  }): Promise<MailMessageDto | null> {
    const diffs: FieldChangeDiff[] = [];

    for (const field of params.trackedFields) {
      const oldValue = params.before[field];
      const newValue = params.after[field];
      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        diffs.push({ field, oldValue, newValue });
      }
    }

    if (diffs.length === 0) {
      return null;
    }

    const targetCompanyId = this.requireCompanyId(params.companyId);
    const targetAuthorId = this.requireUserId(params.authorId);

    const created = await this.prisma.mailMessage.create({
      data: {
        companyId: targetCompanyId,
        resModel: params.resModel,
        resId: params.resId,
        messageType: 'system_tracking',
        body: `Đã cập nhật: ${diffs.map((d) => d.field).join(', ')}`,
        authorId: targetAuthorId,
        trackingValues: diffs as unknown as Prisma.InputJsonValue,
      },
      include: {
        author: { select: { id: true, fullName: true } },
        attachments: true,
      },
    });

    return this.toMessageDto(created);
  }

  async listActivityTypes(companyId?: string): Promise<MailActivityTypeDto[]> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const total = await this.prisma.mailActivityType.count({
      where: { companyId: targetCompanyId },
    });
    if (total === 0) {
      await this.prisma.mailActivityType.createMany({
        data: [
          { companyId: targetCompanyId, name: 'Việc cần làm', code: 'todo', defaultSummary: 'Việc cần làm', delayDays: 5 },
          { companyId: targetCompanyId, name: 'Email', code: 'email', defaultSummary: 'Email', delayDays: 0 },
          { companyId: targetCompanyId, name: 'Cuộc gọi', code: 'call', defaultSummary: 'Cuộc gọi', delayDays: 2 },
          { companyId: targetCompanyId, name: 'Cuộc họp', code: 'meeting', defaultSummary: 'Cuộc họp', delayDays: 0 },
          { companyId: targetCompanyId, name: 'Tài liệu', code: 'document', defaultSummary: 'Tài liệu', delayDays: 5 },
        ],
        skipDuplicates: true,
      });
    }
    const rows = await this.prisma.mailActivityType.findMany({
      where: { companyId: targetCompanyId, isArchived: false },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      name: r.name,
      code: r.code,
      defaultSummary: r.defaultSummary,
      delayDays: r.delayDays,
    }));
  }

  async createActivityType(
    input: CreateMailActivityTypeInput,
    companyId?: string,
  ): Promise<MailActivityTypeDto> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const name = input.name.trim();
    const existing = await this.prisma.mailActivityType.findUnique({
      where: { companyId_name: { companyId: targetCompanyId, name } },
    });
    if (existing && !existing.isArchived) {
      throw new BadRequestException(`Loại hoạt động "${name}" đã tồn tại.`);
    }
    const slug =
      name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'custom';
    const row = existing
      ? await this.prisma.mailActivityType.update({
          where: { id: existing.id },
          data: {
            isArchived: false,
            defaultSummary: input.defaultSummary ?? name,
            delayDays: input.delayDays ?? 0,
          },
        })
      : await this.prisma.mailActivityType.create({
          data: {
            companyId: targetCompanyId,
            name,
            code: slug,
            defaultSummary: input.defaultSummary ?? name,
            delayDays: input.delayDays ?? 0,
          },
        });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      code: row.code,
      defaultSummary: row.defaultSummary,
      delayDays: row.delayDays,
    };
  }

  async updateActivityType(
    id: string,
    input: UpdateMailActivityTypeInput,
    companyId?: string,
  ): Promise<MailActivityTypeDto> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const existing = await this.prisma.mailActivityType.findFirst({
      where: { id, companyId: targetCompanyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy loại hoạt động.');
    }
    const nextName = input.name?.trim();
    if (nextName && nextName !== existing.name) {
      const dup = await this.prisma.mailActivityType.findFirst({
        where: { companyId: targetCompanyId, name: nextName, id: { not: id } },
      });
      if (dup) {
        throw new BadRequestException(`Loại hoạt động "${nextName}" đã tồn tại.`);
      }
    }
    const row = await this.prisma.mailActivityType.update({
      where: { id },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(input.defaultSummary !== undefined
          ? { defaultSummary: input.defaultSummary }
          : {}),
        ...(input.delayDays !== undefined ? { delayDays: input.delayDays } : {}),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      code: row.code,
      defaultSummary: row.defaultSummary,
      delayDays: row.delayDays,
    };
  }

  async deleteActivityType(
    id: string,
    companyId?: string,
  ): Promise<{ id: string }> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const existing = await this.prisma.mailActivityType.findFirst({
      where: { id, companyId: targetCompanyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy loại hoạt động.');
    }
    await this.prisma.mailActivityType.update({
      where: { id },
      data: { isArchived: true },
    });
    return { id };
  }

  async listActivities(
    resModel: string,
    resId: string,
    companyId?: string,
  ): Promise<MailActivityDto[]> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const rows = await this.prisma.mailActivity.findMany({
      where: { companyId: targetCompanyId, resModel, resId },
      include: { assignee: { select: { fullName: true } } },
      orderBy: { dueDate: 'asc' },
    });

    return rows.map((a) => this.toActivityDto(a));
  }

  async createActivity(
    input: CreateMailActivityInput,
    userId?: string,
    companyId?: string,
  ): Promise<MailActivityDto> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const targetUserId = this.requireUserId(userId);

    const created = await this.prisma.mailActivity.create({
      data: {
        companyId: targetCompanyId,
        resModel: input.resModel,
        resId: input.resId,
        activityType: input.activityType,
        summary: input.summary,
        note: input.note,
        dueDate: new Date(input.dueDate),
        assigneeId: input.assigneeId,
        createdBy: targetUserId,
      },
      include: { assignee: { select: { fullName: true } } },
    });

    return this.toActivityDto(created);
  }

  async updateActivity(
    id: string,
    input: UpdateMailActivityInput,
    companyId?: string,
  ): Promise<MailActivityDto> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const existing = await this.prisma.mailActivity.findFirst({
      where: { id, companyId: targetCompanyId },
    });
    if (!existing) {
      throw new NotFoundException(`Activity ${id} not found`);
    }

    const updated = await this.prisma.mailActivity.update({
      where: { id },
      data: {
        ...(input.activityType !== undefined
          ? { activityType: input.activityType }
          : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: new Date(input.dueDate) }
          : {}),
        ...(input.assigneeId !== undefined
          ? { assigneeId: input.assigneeId }
          : {}),
      },
      include: { assignee: { select: { fullName: true } } },
    });

    return this.toActivityDto(updated);
  }

  async deleteActivity(
    id: string,
    companyId?: string,
  ): Promise<{ id: string }> {
    const targetCompanyId = this.requireCompanyId(companyId);
    const existing = await this.prisma.mailActivity.findFirst({
      where: { id, companyId: targetCompanyId },
    });
    if (!existing) {
      throw new NotFoundException(`Activity ${id} not found`);
    }
    await this.prisma.mailActivity.delete({ where: { id } });
    return { id };
  }

  private requireCompanyId(companyId?: string): string {
    const resolved = companyId ?? this.requestContext.getCompanyId();
    if (!resolved) {
      throw new NotFoundException('Active company context is required');
    }
    return resolved;
  }

  private requireUserId(userId?: string): string {
    const resolved = userId ?? this.requestContext.getUserId();
    if (!resolved) {
      throw new NotFoundException('Authenticated user context is required');
    }
    return resolved;
  }

  private toMessageDto(row: {
    id: string;
    resModel: string;
    resId: string;
    messageType: string;
    body: string;
    authorId: string;
    author: { fullName: string };
    trackingValues: Prisma.JsonValue | null;
    attachments: Array<{
      id: string;
      fileName: string;
      mimeType: string;
      fileSize: number;
      url: string;
      createdAt: Date;
      createdBy: string;
    }>;
    createdAt: Date;
  }): MailMessageDto {
    return {
      id: row.id,
      resModel: row.resModel,
      resId: row.resId,
      messageType: row.messageType as MailMessageDto['messageType'],
      body: row.body,
      authorId: row.authorId,
      authorName: row.author.fullName,
      trackingValues: Array.isArray(row.trackingValues)
        ? (row.trackingValues as unknown as FieldChangeDiff[])
        : null,
      attachments: row.attachments.map((att) => ({
        id: att.id,
        fileName: att.fileName,
        mimeType: att.mimeType,
        fileSize: att.fileSize,
        url: att.url,
        createdAt: att.createdAt.toISOString(),
        createdBy: att.createdBy,
      })),
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toActivityDto(row: {
    id: string;
    resModel: string;
    resId: string;
    activityType: string;
    state: string;
    summary: string;
    note: string | null;
    dueDate: Date;
    assigneeId: string;
    assignee: { fullName: string };
    createdAt: Date;
  }): MailActivityDto {
    return {
      id: row.id,
      resModel: row.resModel,
      resId: row.resId,
      activityType: row.activityType as MailActivityDto['activityType'],
      state: row.state as MailActivityDto['state'],
      summary: row.summary,
      note: row.note,
      dueDate: row.dueDate.toISOString(),
      assigneeId: row.assigneeId,
      assigneeName: row.assignee.fullName,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
