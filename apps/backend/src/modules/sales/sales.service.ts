import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  CreatePaymentTermInput,
  CreateSaleOrderInput,
  PaymentTermDto,
  SaleOrderDto,
  SaleOrderLineInput,
  SaleOrderState,
  SignSaleOrderPortalInput,
  UpdateSaleOrderInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { SequenceService } from '../../core/sequences/sequence.service';

export interface SalesOrderConfirmedEvent {
  orderId: string;
  companyId: string;
  code: string;
  partnerId: string;
  opportunityId: string | null;
  amountTotal: number;
  lines: Array<{
    productId: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
}

function toAscii(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function computeLines(lines: SaleOrderLineInput[]) {
  let amountUntaxed = 0;
  let amountTax = 0;

  const computed = lines.map((line) => {
    const gross = line.quantity * line.unitPrice;
    const subtotal = Math.round(gross * (1 - line.discountPercent / 100));
    const taxRate = line.taxRate ?? 0;
    const taxAmount = Math.round((subtotal * taxRate) / 100);
    const total = subtotal + taxAmount;
    amountUntaxed += subtotal;
    amountTax += taxAmount;
    return {
      productId: line.productId ?? null,
      description: line.description,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountPercent: line.discountPercent,
      taxRate,
      subtotal,
      taxAmount,
      total,
    };
  });

  return {
    computed,
    amountUntaxed,
    amountTax,
    amountTotal: amountUntaxed + amountTax,
  };
}

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly sequences: SequenceService,
    private readonly chatter: ChatterService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async listPaymentTerms(): Promise<PaymentTermDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.paymentTerm.findMany({
      where: { companyId, isArchived: false },
      orderBy: { days: 'asc' },
    });
    return rows.map((p) => ({
      id: p.id,
      companyId: p.companyId,
      name: p.name,
      days: p.days,
      note: p.note,
    }));
  }

  async createPaymentTerm(
    input: CreatePaymentTermInput,
  ): Promise<PaymentTermDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.paymentTerm.create({
      data: {
        companyId,
        name: input.name,
        days: input.days,
        note: input.note ?? null,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      days: row.days,
      note: row.note,
    };
  }

  async listOrders(filters: {
    search?: string;
    state?: string;
    partnerId?: string;
    opportunityId?: string;
  }): Promise<SaleOrderDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.saleOrder.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.state ? { state: filters.state } : {}),
        ...(filters.partnerId ? { partnerId: filters.partnerId } : {}),
        ...(filters.opportunityId
          ? { opportunityId: filters.opportunityId }
          : {}),
        ...(filters.search
          ? { code: { contains: filters.search, mode: 'insensitive' } }
          : {}),
      },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
    });

    const partnerIds = Array.from(new Set(rows.map((r) => r.partnerId)));
    const partners = partnerIds.length
      ? await this.prisma.resPartner.findMany({
          where: { id: { in: partnerIds } },
          select: { id: true, name: true },
        })
      : [];
    const partnerMap = new Map(partners.map((p) => [p.id, p.name]));

    return rows.map((r) => this.toOrderDto(r, partnerMap.get(r.partnerId)));
  }

  async getOrderById(id: string): Promise<SaleOrderDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.saleOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!row) throw new NotFoundException(`SaleOrder ${id} not found`);

    const partner = await this.prisma.resPartner.findUnique({
      where: { id: row.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(row, partner?.name);
  }

  async createOrder(input: CreateSaleOrderInput): Promise<SaleOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const code = await this.sequences.nextCode('sale.order', companyId);
    const lines = await this.resolveDefaultTaxRates(input.lines, companyId);
    const { computed, amountUntaxed, amountTax, amountTotal } = computeLines(lines);

    const created = await this.prisma.saleOrder.create({
      data: {
        companyId,
        code,
        partnerId: input.partnerId,
        opportunityId: input.opportunityId ?? null,
        paymentTermId: input.paymentTermId ?? null,
        state: 'draft',
        validityDate: input.validityDate ? new Date(input.validityDate) : null,
        amountUntaxed,
        amountTax,
        amountTotal,
        note: input.note ?? null,
        customFields: input.customFields as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        lines: { create: computed },
      },
      include: { lines: true },
    });

    const partner = await this.prisma.resPartner.findUnique({
      where: { id: created.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(created, partner?.name);
  }

  async updateOrder(
    id: string,
    input: UpdateSaleOrderInput,
  ): Promise<SaleOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.saleOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!existing) throw new NotFoundException(`SaleOrder ${id} not found`);
    if (existing.state !== 'draft' && existing.state !== 'sent') {
      throw new BadRequestException(
        'Only draft or sent quotations can be edited',
      );
    }

    const totals = input.lines
      ? computeLines(await this.resolveDefaultTaxRates(input.lines, companyId))
      : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (totals) {
        await tx.saleOrderLine.deleteMany({ where: { orderId: id } });
      }
      return tx.saleOrder.update({
        where: { id },
        data: {
          ...(input.partnerId !== undefined
            ? { partnerId: input.partnerId }
            : {}),
          ...(input.opportunityId !== undefined
            ? { opportunityId: input.opportunityId }
            : {}),
          ...(input.paymentTermId !== undefined
            ? { paymentTermId: input.paymentTermId }
            : {}),
          ...(input.validityDate !== undefined
            ? {
                validityDate: input.validityDate
                  ? new Date(input.validityDate)
                  : null,
              }
            : {}),
          ...(input.note !== undefined ? { note: input.note } : {}),
          ...(input.customFields !== undefined
            ? { customFields: input.customFields as Prisma.InputJsonValue }
            : {}),
          ...(totals
            ? {
                amountUntaxed: totals.amountUntaxed,
                amountTax: totals.amountTax,
                amountTotal: totals.amountTotal,
                lines: { create: totals.computed },
              }
            : {}),
          updatedBy: userId ?? null,
        },
        include: { lines: true },
      });
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'sale.order',
        resId: id,
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['amountTotal', 'paymentTermId', 'validityDate'],
      });
    }

    const partner = await this.prisma.resPartner.findUnique({
      where: { id: updated.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(updated, partner?.name);
  }

  async sendQuotation(id: string): Promise<SaleOrderDto> {
    return this.transitionState(id, ['draft'], 'sent');
  }

  async confirmOrder(id: string): Promise<SaleOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.saleOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!existing) throw new NotFoundException(`SaleOrder ${id} not found`);
    if (existing.state !== 'draft' && existing.state !== 'sent') {
      throw new BadRequestException(
        `Cannot confirm order in state "${existing.state}"`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      return tx.saleOrder.update({
        where: { id },
        data: { state: 'sale', updatedBy: userId ?? null },
        include: { lines: true },
      });
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'sale.order',
        resId: id,
        before: { state: existing.state },
        after: { state: updated.state },
        trackedFields: ['state'],
      });
    }

    this.emitOrderConfirmed(updated);

    const partner = await this.prisma.resPartner.findUnique({
      where: { id: updated.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(updated, partner?.name);
  }

  async lockOrder(id: string): Promise<SaleOrderDto> {
    return this.transitionState(id, ['sale'], 'done');
  }

  async cancelOrder(id: string): Promise<SaleOrderDto> {
    return this.transitionState(id, ['draft', 'sent', 'sale'], 'cancel');
  }

  async getByPortalToken(token: string): Promise<SaleOrderDto> {
    const row = await this.prisma.saleOrder.findUnique({
      where: { portalToken: token },
      include: { lines: true },
    });
    if (!row || row.isArchived) {
      throw new NotFoundException('Quotation not found');
    }
    const partner = await this.prisma.resPartner.findUnique({
      where: { id: row.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(row, partner?.name);
  }

  async signByPortalToken(
    token: string,
    input: SignSaleOrderPortalInput,
  ): Promise<SaleOrderDto> {
    const existing = await this.prisma.saleOrder.findUnique({
      where: { portalToken: token },
      include: { lines: true },
    });
    if (!existing || existing.isArchived) {
      throw new NotFoundException('Quotation not found');
    }
    if (existing.state !== 'draft' && existing.state !== 'sent') {
      throw new BadRequestException('Order is already confirmed or closed');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      return tx.saleOrder.update({
        where: { id: existing.id },
        data: {
          state: 'sale',
          signedBy: input.signedBy,
          signedAt: new Date(),
          signatureData: input.signatureData,
        },
        include: { lines: true },
      });
    });

    this.emitOrderConfirmed(updated);

    const partner = await this.prisma.resPartner.findUnique({
      where: { id: updated.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(updated, partner?.name);
  }

  async generateQuotationPdf(order: SaleOrderDto): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    let y = 790;
    page.drawText('QUOTATION / SALE ORDER', {
      x: 50,
      y,
      size: 18,
      font: boldFont,
      color: rgb(0.44, 0.29, 0.4),
    });

    y -= 28;
    page.drawText(`Order Code: ${toAscii(order.code)}`, { x: 50, y, size: 11, font: boldFont });
    page.drawText(`Status: ${order.state.toUpperCase()}`, { x: 350, y, size: 11, font });

    y -= 18;
    page.drawText(`Customer: ${toAscii(order.partnerName || order.partnerId)}`, {
      x: 50,
      y,
      size: 11,
      font,
    });
    y -= 16;
    page.drawText(`Order Date: ${order.orderDate.slice(0, 10)}`, { x: 50, y, size: 10, font });

    y -= 30;
    page.drawText('Description', { x: 50, y, size: 10, font: boldFont });
    page.drawText('Qty', { x: 280, y, size: 10, font: boldFont });
    page.drawText('Unit Price', { x: 330, y, size: 10, font: boldFont });
    page.drawText('Tax%', { x: 420, y, size: 10, font: boldFont });
    page.drawText('Total', { x: 470, y, size: 10, font: boldFont });

    y -= 16;
    for (const line of order.lines) {
      if (y < 120) break;
      page.drawText(toAscii(line.description).slice(0, 38), { x: 50, y, size: 9, font });
      page.drawText(String(line.quantity), { x: 280, y, size: 9, font });
      page.drawText(line.unitPrice.toLocaleString('en-US'), { x: 330, y, size: 9, font });
      page.drawText(`${line.taxRate}%`, { x: 420, y, size: 9, font });
      page.drawText(line.total.toLocaleString('en-US'), { x: 470, y, size: 9, font });
      y -= 16;
    }

    y -= 20;
    page.drawText(`Untaxed Amount: ${order.amountUntaxed.toLocaleString('en-US')}`, {
      x: 330,
      y,
      size: 10,
      font,
    });
    y -= 16;
    page.drawText(`Tax Amount: ${order.amountTax.toLocaleString('en-US')}`, {
      x: 330,
      y,
      size: 10,
      font,
    });
    y -= 18;
    page.drawText(`Grand Total: ${order.amountTotal.toLocaleString('en-US')}`, {
      x: 330,
      y,
      size: 12,
      font: boldFont,
    });

    if (order.signedBy) {
      y -= 30;
      page.drawText(`Signed online by: ${toAscii(order.signedBy)}`, {
        x: 50,
        y,
        size: 10,
        font,
      });
    }

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }

  private async transitionState(
    id: string,
    allowedFrom: SaleOrderState[],
    nextState: SaleOrderState,
  ): Promise<SaleOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.saleOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!existing) throw new NotFoundException(`SaleOrder ${id} not found`);
    if (!allowedFrom.includes(existing.state as SaleOrderState)) {
      throw new BadRequestException(
        `Cannot transition order from "${existing.state}" to "${nextState}"`,
      );
    }

    const updated = await this.prisma.saleOrder.update({
      where: { id },
      data: { state: nextState, updatedBy: userId ?? null },
      include: { lines: true },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'sale.order',
        resId: id,
        before: { state: existing.state },
        after: { state: updated.state },
        trackedFields: ['state'],
      });
    }

    const partner = await this.prisma.resPartner.findUnique({
      where: { id: updated.partnerId },
      select: { name: true },
    });
    return this.toOrderDto(updated, partner?.name);
  }

  private emitOrderConfirmed(order: {
    id: string;
    companyId: string;
    code: string;
    partnerId: string;
    opportunityId: string | null;
    amountTotal: number;
    lines: Array<{
      productId: string | null;
      description: string;
      quantity: number;
      unitPrice: number;
      total: number;
    }>;
  }): void {
    const payload: SalesOrderConfirmedEvent = {
      orderId: order.id,
      companyId: order.companyId,
      code: order.code,
      partnerId: order.partnerId,
      opportunityId: order.opportunityId,
      amountTotal: order.amountTotal,
      lines: order.lines.map((l) => ({
        productId: l.productId,
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        total: l.total,
      })),
    };
    this.eventEmitter.emit('sales.order.confirmed', payload);
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }

  private async resolveDefaultTaxRates<T extends SaleOrderLineInput>(
    lines: T[],
    companyId: string,
  ): Promise<Array<T & { taxRate: number }>> {
    const productIds = Array.from(
      new Set(lines.flatMap((line) => (line.productId ? [line.productId] : []))),
    );
    if (productIds.length === 0) {
      return lines.map((line) => ({ ...line, taxRate: line.taxRate ?? 10 }));
    }

    const products = await this.prisma.productTemplate.findMany({
      where: { companyId, id: { in: productIds }, isArchived: false },
      select: { id: true, defaultTaxIds: true },
    });
    const taxIds = Array.from(new Set(products.flatMap((product) => product.defaultTaxIds)));
    const taxes = taxIds.length
      ? await this.prisma.accountTax.findMany({
          where: { companyId, id: { in: taxIds }, type: 'sale', isArchived: false },
          select: { id: true, rate: true },
        })
      : [];
    const rateByTaxId = new Map(taxes.map((tax) => [tax.id, tax.rate]));
    const rateByProductId = new Map(
      products.map((product) => [
        product.id,
        product.defaultTaxIds.reduce((sum, taxId) => sum + (rateByTaxId.get(taxId) ?? 0), 0),
      ]),
    );

    return lines.map((line) => ({
      ...line,
      taxRate: line.taxRate ?? (line.productId ? rateByProductId.get(line.productId) ?? 0 : 10),
    }));
  }

  private toOrderDto(
    row: {
      id: string;
      companyId: string;
      code: string;
      partnerId: string;
      opportunityId: string | null;
      paymentTermId: string | null;
      state: string;
      orderDate: Date;
      validityDate: Date | null;
      amountUntaxed: number;
      amountTax: number;
      amountTotal: number;
      portalToken: string;
      signedBy: string | null;
      signedAt: Date | null;
      note: string | null;
      customFields: Prisma.JsonValue;
      isArchived: boolean;
      createdAt: Date;
      updatedAt: Date;
      lines: Array<{
        id: string;
        productId: string | null;
        description: string;
        quantity: number;
        unitPrice: number;
        discountPercent: number;
        taxRate: number;
        subtotal: number;
        taxAmount: number;
        total: number;
      }>;
    },
    partnerName?: string | null,
  ): SaleOrderDto {
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      partnerId: row.partnerId,
      partnerName: partnerName ?? null,
      opportunityId: row.opportunityId,
      paymentTermId: row.paymentTermId,
      state: row.state as SaleOrderState,
      orderDate: row.orderDate.toISOString(),
      validityDate: row.validityDate ? row.validityDate.toISOString() : null,
      amountUntaxed: row.amountUntaxed,
      amountTax: row.amountTax,
      amountTotal: row.amountTotal,
      portalToken: row.portalToken,
      signedBy: row.signedBy,
      signedAt: row.signedAt ? row.signedAt.toISOString() : null,
      note: row.note,
      lines: row.lines,
      customFields: (row.customFields as Record<string, unknown>) ?? {},
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
