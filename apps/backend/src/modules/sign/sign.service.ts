import * as crypto from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CompleteSignRequestInput,
  CreateSignRequestInput,
  CreateSignTemplateInput,
  SignFieldPlacement,
  SignRequestDto,
  SignTemplateDto,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';

function toAscii(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ');
}

@Injectable()
export class SignService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly documents: DocumentsService,
  ) {}

  async listTemplates(): Promise<SignTemplateDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.signTemplate.findMany({
      where: { companyId, isArchived: false },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((t) => this.toTemplateDto(t));
  }

  async createTemplate(
    input: CreateSignTemplateInput,
  ): Promise<SignTemplateDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const cleanBase64 = this.stripDataUrlPrefix(input.pdfBase64);
    // Validate PDF is parseable
    try {
      await PDFDocument.load(Buffer.from(cleanBase64, 'base64'));
    } catch {
      throw new BadRequestException('File tải lên không phải là PDF hợp lệ.');
    }

    const created = await this.prisma.signTemplate.create({
      data: {
        companyId,
        name: input.name,
        description: input.description ?? null,
        sourceFileName: input.sourceFileName,
        pdfBase64: cleanBase64,
        fields: input.fields as unknown as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return this.toTemplateDto(created);
  }

  async updateTemplateFields(
    id: string,
    fields: SignFieldPlacement[],
  ): Promise<SignTemplateDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.signTemplate.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`SignTemplate ${id} not found`);

    const updated = await this.prisma.signTemplate.update({
      where: { id },
      data: { fields: fields as unknown as Prisma.InputJsonValue },
    });
    return this.toTemplateDto(updated);
  }

  async getTemplatePdf(id: string): Promise<{ buffer: Buffer; name: string }> {
    const companyId = this.requireCompanyId();
    const t = await this.prisma.signTemplate.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!t) throw new NotFoundException(`SignTemplate ${id} not found`);
    return {
      buffer: Buffer.from(t.pdfBase64, 'base64'),
      name: t.sourceFileName,
    };
  }

  async listRequests(): Promise<SignRequestDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.signRequest.findMany({
      where: { companyId, isArchived: false },
      include: { template: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toRequestDto(r));
  }

  async createRequest(input: CreateSignRequestInput): Promise<SignRequestDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const template = await this.prisma.signTemplate.findFirst({
      where: { id: input.templateId, companyId, isArchived: false },
    });
    if (!template) {
      throw new NotFoundException(`SignTemplate ${input.templateId} not found`);
    }

    const count = await this.prisma.signRequest.count({ where: { companyId } });
    const code = `SIGN/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.signRequest.create({
      data: {
        companyId,
        code,
        templateId: template.id,
        title: input.title,
        state: 'sent',
        signerName: input.signerName,
        signerEmail: input.signerEmail,
        signerRole: input.signerRole,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
      include: { template: { select: { name: true } } },
    });

    return this.toRequestDto(created);
  }

  async getPublicRequest(token: string) {
    const req = await this.prisma.signRequest.findUnique({
      where: { token },
      include: { template: true },
    });
    if (!req || req.isArchived) {
      throw new NotFoundException('Yêu cầu ký không tồn tại.');
    }
    return {
      request: this.toRequestDto(req),
      fields: (req.template.fields as unknown as SignFieldPlacement[]) || [],
      sourceFileName: req.template.sourceFileName,
    };
  }

  async getPublicPdf(
    token: string,
    signed = false,
  ): Promise<{ buffer: Buffer; name: string }> {
    const req = await this.prisma.signRequest.findUnique({
      where: { token },
      include: { template: true },
    });
    if (!req || req.isArchived) {
      throw new NotFoundException('Yêu cầu ký không tồn tại.');
    }
    if (signed) {
      if (!req.signedPdfBase64) {
        throw new BadRequestException('Tài liệu này chưa được ký.');
      }
      return {
        buffer: Buffer.from(req.signedPdfBase64, 'base64'),
        name: `signed-${req.template.sourceFileName}`,
      };
    }
    return {
      buffer: Buffer.from(req.template.pdfBase64, 'base64'),
      name: req.template.sourceFileName,
    };
  }

  async getSignedPdfById(
    id: string,
  ): Promise<{ buffer: Buffer; name: string }> {
    const companyId = this.requireCompanyId();
    const req = await this.prisma.signRequest.findFirst({
      where: { id, companyId, isArchived: false },
      include: { template: true },
    });
    if (!req) throw new NotFoundException(`SignRequest ${id} not found`);
    if (!req.signedPdfBase64) {
      throw new BadRequestException('Yêu cầu ký này chưa hoàn tất.');
    }
    return {
      buffer: Buffer.from(req.signedPdfBase64, 'base64'),
      name: `signed-${req.template.sourceFileName}`,
    };
  }

  async completePublicSign(
    token: string,
    input: CompleteSignRequestInput,
  ): Promise<SignRequestDto> {
    const req = await this.prisma.signRequest.findUnique({
      where: { token },
      include: { template: true },
    });
    if (!req || req.isArchived) {
      throw new NotFoundException('Yêu cầu ký không tồn tại.');
    }
    if (req.state === 'signed') {
      throw new BadRequestException('Tài liệu này đã được ký trước đó.');
    }
    if (req.state === 'cancelled') {
      throw new BadRequestException('Yêu cầu ký đã bị hủy.');
    }

    const pdfBytes = Buffer.from(req.template.pdfBase64, 'base64');
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = pdfDoc.getPages();
    const fields =
      (req.template.fields as unknown as SignFieldPlacement[]) || [];
    const signedAt = new Date();

    for (const field of fields) {
      const val = input.fieldValues[field.id];
      if (!val) continue;
      const pageIndex = Math.min(Math.max(0, field.page - 1), pages.length - 1);
      const page = pages[pageIndex];
      const { width: pageW, height: pageH } = page.getSize();

      const boxX = field.x * pageW;
      const boxW = field.width * pageW;
      const boxH = field.height * pageH;
      const boxY = pageH - (field.y + field.height) * pageH;

      if (field.type === 'signature' && val.startsWith('data:image/png;base64,')) {
        try {
          const imgBytes = Buffer.from(val.slice('data:image/png;base64,'.length), 'base64');
          const png = await pdfDoc.embedPng(imgBytes);
          page.drawImage(png, {
            x: boxX,
            y: boxY,
            width: boxW,
            height: boxH,
          });
        } catch {
          page.drawText(toAscii(input.signerName), {
            x: boxX + 4,
            y: boxY + boxH / 3,
            size: 14,
            font: fontBold,
            color: rgb(0.1, 0.2, 0.55),
          });
        }
      } else {
        const display =
          field.type === 'checkbox'
            ? val === 'true' || val === '1'
              ? '[X]'
              : '[ ]'
            : toAscii(val);
        page.drawText(display, {
          x: boxX + 4,
          y: boxY + boxH / 3,
          size: field.type === 'signature' ? 14 : 10,
          font: field.type === 'signature' ? fontBold : font,
          color:
            field.type === 'signature'
              ? rgb(0.1, 0.2, 0.55)
              : rgb(0.12, 0.12, 0.15),
        });
      }
    }

    // Stamp verification footer on last page
    const lastPage = pages[pages.length - 1];
    const prelimBytes = await pdfDoc.save();
    const prelimHash = crypto
      .createHash('sha256')
      .update(prelimBytes)
      .digest('hex')
      .slice(0, 16);

    lastPage.drawText(
      toAscii(
        `Digitally signed by ${input.signerName} (${req.signerEmail}) at ${signedAt.toISOString()} | Ref: ${req.code} | Verify: ${prelimHash}`,
      ),
      {
        x: 36,
        y: 20,
        size: 7.5,
        font,
        color: rgb(0.35, 0.35, 0.4),
      },
    );

    const finalPdfBytes = await pdfDoc.save();
    const finalBuffer = Buffer.from(finalPdfBytes);
    const signedSha256 = crypto
      .createHash('sha256')
      .update(finalBuffer)
      .digest('hex');
    const signedPdfBase64 = finalBuffer.toString('base64');

    // Automatically store signed PDF in Documents module
    const folderId = await this.documents.ensureFolderByName(
      req.companyId,
      'Hợp đồng đã ký',
      'Lưu trữ tự động các tài liệu PDF đã ký điện tử kèm mã SHA-256.',
    );
    const savedDoc = await this.documents.uploadFile(
      {
        folderId,
        name: `${req.code.replace(/\//g, '-')}-${req.template.sourceFileName}`,
        mimeType: 'application/pdf',
        contentBase64: signedPdfBase64,
        tags: ['signed', 'sha256'],
      },
      req.companyId,
    );

    const updated = await this.prisma.signRequest.update({
      where: { id: req.id },
      data: {
        state: 'signed',
        signerName: input.signerName,
        fieldValues: input.fieldValues as unknown as Prisma.InputJsonValue,
        signedAt,
        signedPdfBase64,
        signedSha256,
        signedDocumentId: savedDoc.id,
      },
      include: { template: { select: { name: true } } },
    });

    return this.toRequestDto(updated);
  }

  private stripDataUrlPrefix(raw: string): string {
    const idx = raw.indexOf('base64,');
    return idx >= 0 ? raw.slice(idx + 7) : raw;
  }

  private toTemplateDto(
    t: Prisma.SignTemplateGetPayload<Record<string, never>>,
  ): SignTemplateDto {
    return {
      id: t.id,
      companyId: t.companyId,
      name: t.name,
      description: t.description,
      sourceFileName: t.sourceFileName,
      fields: (t.fields as unknown as SignFieldPlacement[]) || [],
      createdAt: t.createdAt.toISOString(),
    };
  }

  private toRequestDto(
    r: Prisma.SignRequestGetPayload<{
      include: { template: { select: { name: true } } };
    }>,
  ): SignRequestDto {
    return {
      id: r.id,
      companyId: r.companyId,
      code: r.code,
      templateId: r.templateId,
      templateName: r.template.name,
      title: r.title,
      state: r.state as 'draft' | 'sent' | 'signed' | 'cancelled',
      signerName: r.signerName,
      signerEmail: r.signerEmail,
      signerRole: r.signerRole,
      token: r.token,
      fieldValues: (r.fieldValues as unknown as Record<string, string>) || {},
      signedAt: r.signedAt ? r.signedAt.toISOString() : null,
      signedSha256: r.signedSha256,
      signedDocumentId: r.signedDocumentId,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
