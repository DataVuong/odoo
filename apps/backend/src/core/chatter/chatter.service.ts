import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateMailActivityInput,
  CreateMailMessageInput,
  FieldChangeDiff,
  MailActivityDto,
  MailMessageDto,
  UpdateMailActivityInput,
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
        body: `Updated fields: ${diffs.map((d) => d.field).join(', ')}`,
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
