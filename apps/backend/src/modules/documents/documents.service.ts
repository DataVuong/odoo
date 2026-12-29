import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AccountMoveDto,
  CreateDocumentFolderInput,
  DocumentFileDto,
  DocumentFolderDto,
  HrExpenseDto,
  ShareDocumentInput,
  UploadDocumentFileInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ExpensesService } from '../expenses/expenses.service';
import { InvoicingService } from '../invoicing/invoicing.service';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly invoicing: InvoicingService,
    private readonly expenses: ExpensesService,
  ) {}

  async listFolders(): Promise<DocumentFolderDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.documentFolder.findMany({
      where: { companyId, isArchived: false },
      include: {
        _count: { select: { files: { where: { isArchived: false } } } },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map((f) => ({
      id: f.id,
      companyId: f.companyId,
      name: f.name,
      parentId: f.parentId,
      description: f.description,
      fileCount: f._count.files,
    }));
  }

  async createFolder(
    input: CreateDocumentFolderInput,
  ): Promise<DocumentFolderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.documentFolder.findUnique({
      where: { companyId_name: { companyId, name: input.name } },
    });
    if (existing) {
      throw new ConflictException(`Thư mục "${input.name}" đã tồn tại.`);
    }
    const created = await this.prisma.documentFolder.create({
      data: {
        companyId,
        name: input.name,
        parentId: input.parentId ?? null,
        description: input.description ?? null,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return {
      id: created.id,
      companyId: created.companyId,
      name: created.name,
      parentId: created.parentId,
      description: created.description,
      fileCount: 0,
    };
  }

  async ensureFolderByName(
    companyId: string,
    name: string,
    description?: string,
  ): Promise<string> {
    const folder = await this.prisma.documentFolder.upsert({
      where: { companyId_name: { companyId, name } },
      update: {},
      create: {
        companyId,
        name,
        description: description ?? null,
      },
    });
    return folder.id;
  }

  async listFiles(filters: {
    folderId?: string;
    tag?: string;
  }): Promise<DocumentFileDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.documentFile.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.folderId ? { folderId: filters.folderId } : {}),
        ...(filters.tag ? { tags: { has: filters.tag } } : {}),
      },
      include: {
        folder: { select: { name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => this.toFileDto(r));
  }

  async uploadFile(
    input: UploadDocumentFileInput,
    overrideCompanyId?: string,
  ): Promise<DocumentFileDto> {
    const companyId = overrideCompanyId ?? this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const cleanBase64 = this.stripDataUrlPrefix(input.contentBase64);
    const buffer = Buffer.from(cleanBase64, 'base64');
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    const created = await this.prisma.documentFile.create({
      data: {
        companyId,
        folderId: input.folderId ?? null,
        name: input.name,
        mimeType: input.mimeType,
        sizeBytes: buffer.length,
        contentBase64: cleanBase64,
        version: 1,
        tags: input.tags,
        sha256,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        versions: {
          create: {
            version: 1,
            mimeType: input.mimeType,
            sizeBytes: buffer.length,
            contentBase64: cleanBase64,
            sha256,
            createdBy: userId ?? null,
          },
        },
      },
      include: {
        folder: { select: { name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
    });

    return this.toFileDto(created);
  }

  async uploadNewVersion(
    id: string,
    body: { contentBase64: string; mimeType?: string },
  ): Promise<DocumentFileDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.documentFile.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`DocumentFile ${id} not found`);

    const cleanBase64 = this.stripDataUrlPrefix(body.contentBase64);
    const buffer = Buffer.from(cleanBase64, 'base64');
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const nextVersion = existing.version + 1;
    const mimeType = body.mimeType || existing.mimeType;

    const updated = await this.prisma.documentFile.update({
      where: { id },
      data: {
        version: nextVersion,
        mimeType,
        sizeBytes: buffer.length,
        contentBase64: cleanBase64,
        sha256,
        updatedBy: userId ?? null,
        versions: {
          create: {
            version: nextVersion,
            mimeType,
            sizeBytes: buffer.length,
            contentBase64: cleanBase64,
            sha256,
            createdBy: userId ?? null,
          },
        },
      },
      include: {
        folder: { select: { name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
    });

    return this.toFileDto(updated);
  }

  async getFileContent(
    id: string,
  ): Promise<{ buffer: Buffer; mimeType: string; name: string }> {
    const companyId = this.requireCompanyId();
    const file = await this.prisma.documentFile.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!file) throw new NotFoundException(`DocumentFile ${id} not found`);
    return {
      buffer: Buffer.from(file.contentBase64, 'base64'),
      mimeType: file.mimeType,
      name: file.name,
    };
  }

  async createShareLink(
    id: string,
    input: ShareDocumentInput,
  ): Promise<DocumentFileDto> {
    const companyId = this.requireCompanyId();
    const file = await this.prisma.documentFile.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!file) throw new NotFoundException(`DocumentFile ${id} not found`);

    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + input.expiresInHours * 3600000);

    const updated = await this.prisma.documentFile.update({
      where: { id },
      data: {
        shareToken: token,
        shareExpiresAt: expiresAt,
      },
      include: {
        folder: { select: { name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
    });

    return this.toFileDto(updated);
  }

  async getSharedFileMeta(token: string): Promise<DocumentFileDto> {
    const file = await this.prisma.documentFile.findUnique({
      where: { shareToken: token },
      include: {
        folder: { select: { name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
    });
    if (!file || file.isArchived) {
      throw new NotFoundException('Link chia sẻ không tồn tại.');
    }
    if (file.shareExpiresAt && file.shareExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Link chia sẻ đã hết hạn.');
    }
    return this.toFileDto(file);
  }

  async getSharedFileContent(
    token: string,
  ): Promise<{ buffer: Buffer; mimeType: string; name: string }> {
    const file = await this.prisma.documentFile.findUnique({
      where: { shareToken: token },
    });
    if (!file || file.isArchived) {
      throw new NotFoundException('Link chia sẻ không tồn tại.');
    }
    if (file.shareExpiresAt && file.shareExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Link chia sẻ đã hết hạn.');
    }
    return {
      buffer: Buffer.from(file.contentBase64, 'base64'),
      mimeType: file.mimeType,
      name: file.name,
    };
  }

  async createVendorBillFromFile(
    id: string,
    body?: { partnerId?: string; amount?: number },
  ): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const file = await this.prisma.documentFile.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!file) throw new NotFoundException(`DocumentFile ${id} not found`);

    let partnerId = body?.partnerId;
    if (!partnerId) {
      const vendor =
        (await this.prisma.resPartner.findFirst({
          where: { companyId, isVendor: true, isArchived: false },
        })) ||
        (await this.prisma.resPartner.findFirst({
          where: { companyId, isArchived: false },
        }));
      if (!vendor) {
        throw new BadRequestException(
          'Cần ít nhất 1 đối tác trong Danh bạ để tạo hóa đơn mua.',
        );
      }
      partnerId = vendor.id;
    }

    const bill = await this.invoicing.createInvoice({
      moveType: 'in_invoice',
      partnerId,
      ref: file.name,
      sourceModel: 'document.file',
      sourceId: file.id,
      note: `Tạo nhanh từ tài liệu: ${file.name}`,
      lines: [
        {
          name: `Chứng từ mua hàng: ${file.name}`,
          quantity: 1,
          unitPrice: body?.amount && body.amount > 0 ? body.amount : 1000000,
          taxRate: 10,
        },
      ],
      customFields: {},
    });

    await this.prisma.documentFile.update({
      where: { id: file.id },
      data: { linkedModel: 'account.move', linkedId: bill.id },
    });

    return bill;
  }

  async createExpenseFromFile(
    id: string,
    body?: { amount?: number; category?: string },
  ): Promise<HrExpenseDto> {
    const companyId = this.requireCompanyId();
    const file = await this.prisma.documentFile.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!file) throw new NotFoundException(`DocumentFile ${id} not found`);

    const expense = await this.expenses.createExpense({
      name: `Chi phí theo chứng từ: ${file.name}`,
      category: body?.category || 'Văn phòng phẩm & Chứng từ',
      amount: body?.amount && body.amount > 0 ? body.amount : 500000,
      paidBy: 'employee',
      documentFileId: file.id,
      receiptUrl: `/api/v1/documents/files/${file.id}/content`,
      description: `Đính kèm từ Kho tài liệu (${file.name})`,
    });

    await this.prisma.documentFile.update({
      where: { id: file.id },
      data: { linkedModel: 'hr.expense', linkedId: expense.id },
    });

    return expense;
  }

  private stripDataUrlPrefix(raw: string): string {
    const idx = raw.indexOf('base64,');
    return idx >= 0 ? raw.slice(idx + 7) : raw;
  }

  private toFileDto(
    f: Prisma.DocumentFileGetPayload<{
      include: { folder: { select: { name: true } }; versions: true };
    }>,
  ): DocumentFileDto {
    return {
      id: f.id,
      companyId: f.companyId,
      folderId: f.folderId,
      folderName: f.folder?.name ?? null,
      name: f.name,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      version: f.version,
      tags: f.tags,
      shareToken: f.shareToken,
      shareExpiresAt: f.shareExpiresAt ? f.shareExpiresAt.toISOString() : null,
      linkedModel: f.linkedModel,
      linkedId: f.linkedId,
      sha256: f.sha256,
      versions: f.versions.map((v) => ({
        id: v.id,
        version: v.version,
        mimeType: v.mimeType,
        sizeBytes: v.sizeBytes,
        sha256: v.sha256,
        createdAt: v.createdAt.toISOString(),
      })),
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
