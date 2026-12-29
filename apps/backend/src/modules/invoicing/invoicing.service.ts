import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AccountMoveDto,
  AccountPaymentDto,
  CreateInvoiceInput,
  RegisterPaymentInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AccountingService } from '../accounting/accounting.service';

@Injectable()
export class InvoicingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
    private readonly accounting: AccountingService,
  ) {}

  async listInvoices(filters: {
    moveType?: string;
    state?: string;
    partnerId?: string;
    sourceModel?: string;
    sourceId?: string;
  }): Promise<AccountMoveDto[]> {
    const companyId = this.requireCompanyId();
    await this.accounting.ensureDefaultAccountsAndJournals(companyId);

    const allowedTypes = ['out_invoice', 'in_invoice', 'out_refund', 'in_refund'];
    const rows = await this.prisma.accountMove.findMany({
      where: {
        companyId,
        isArchived: false,
        moveType:
          filters.moveType && allowedTypes.includes(filters.moveType)
            ? filters.moveType
            : { in: allowedTypes },
        ...(filters.state ? { state: filters.state } : {}),
        ...(filters.partnerId ? { partnerId: filters.partnerId } : {}),
        ...(filters.sourceModel ? { sourceModel: filters.sourceModel } : {}),
        ...(filters.sourceId ? { sourceId: filters.sourceId } : {}),
      },
      include: {
        journal: true,
        lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.accounting.toMoveDto(r));
  }

  async getInvoiceById(id: string): Promise<AccountMoveDto> {
    return this.accounting.getMoveById(id);
  }

  async createInvoice(input: CreateInvoiceInput): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    await this.accounting.ensureDefaultAccountsAndJournals(companyId);

    const isSaleSide =
      input.moveType === 'out_invoice' || input.moveType === 'out_refund';
    const isRefund =
      input.moveType === 'out_refund' || input.moveType === 'in_refund';

    const [accounts, journals] = await Promise.all([
      this.prisma.accountAccount.findMany({ where: { companyId } }),
      this.prisma.accountJournal.findMany({ where: { companyId } }),
    ]);

    const accByCode = new Map(accounts.map((a) => [a.code, a]));
    const journal =
      (input.journalId
        ? journals.find((j) => j.id === input.journalId)
        : undefined) ||
      journals.find((j) => j.journalType === (isSaleSide ? 'sale' : 'purchase')) ||
      journals[0];

    if (!journal) {
      throw new BadRequestException('Không tìm thấy sổ nhật ký phù hợp.');
    }

    const defaultLineAccount = isSaleSide
      ? accByCode.get('511') || accounts[0]
      : accByCode.get('642') || accounts[0];
    const receivableAccount = accByCode.get('131') || accounts[0];
    const payableAccount = accByCode.get('331') || accounts[0];
    const outputTaxAccount = accByCode.get('3331') || payableAccount;
    const inputTaxAccount = accByCode.get('133') || receivableAccount;

    let amountUntaxed = 0;
    let amountTax = 0;

    const lineCreates: Array<{
      accountId: string;
      partnerId: string | null;
      productId: string | null;
      name: string;
      quantity: number;
      unitPrice: number;
      taxRate: number;
      debit: number;
      credit: number;
    }> = [];

    for (const l of input.lines) {
      const subtotal = Math.round(l.quantity * l.unitPrice);
      const taxAmt = Math.round((subtotal * l.taxRate) / 100);
      amountUntaxed += subtotal;
      amountTax += taxAmt;

      const lineAccId = l.accountId || defaultLineAccount.id;
      // out_invoice: Credit 511; out_refund: Debit 511
      // in_invoice: Debit 642; in_refund: Credit 642
      const isCreditSide = (isSaleSide && !isRefund) || (!isSaleSide && isRefund);

      lineCreates.push({
        accountId: lineAccId,
        partnerId: input.partnerId,
        productId: l.productId ?? null,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        debit: isCreditSide ? 0 : subtotal,
        credit: isCreditSide ? subtotal : 0,
      });
    }

    const amountTotal = amountUntaxed + amountTax;

    if (amountTax > 0) {
      const isCreditSide = (isSaleSide && !isRefund) || (!isSaleSide && isRefund);
      lineCreates.push({
        accountId: isSaleSide ? outputTaxAccount.id : inputTaxAccount.id,
        partnerId: input.partnerId,
        productId: null,
        name: isSaleSide ? 'Thuế GTGT đầu ra' : 'Thuế GTGT đầu vào',
        quantity: 1,
        unitPrice: amountTax,
        taxRate: 0,
        debit: isCreditSide ? 0 : amountTax,
        credit: isCreditSide ? amountTax : 0,
      });
    }

    // Balancing counterpart line: Receivable (131) or Payable (331)
    const counterpartIsDebit = (isSaleSide && !isRefund) || (!isSaleSide && isRefund);
    lineCreates.push({
      accountId: isSaleSide ? receivableAccount.id : payableAccount.id,
      partnerId: input.partnerId,
      productId: null,
      name: isSaleSide ? 'Phải thu khách hàng' : 'Phải trả nhà cung cấp',
      quantity: 1,
      unitPrice: amountTotal,
      taxRate: 0,
      debit: counterpartIsDebit ? amountTotal : 0,
      credit: counterpartIsDebit ? 0 : amountTotal,
    });

    const prefix =
      input.moveType === 'out_invoice'
        ? 'INV'
        : input.moveType === 'in_invoice'
          ? 'BILL'
          : input.moveType === 'out_refund'
            ? 'RINV'
            : 'RBILL';

    const created = await this.prisma.$transaction(async (tx) => {
      const code = await this.accounting.nextMoveCode(tx, companyId, prefix);
      return tx.accountMove.create({
        data: {
          companyId,
          code,
          moveType: input.moveType,
          state: 'draft',
          paymentState: 'not_paid',
          journalId: journal.id,
          partnerId: input.partnerId,
          invoiceDate: input.invoiceDate
            ? new Date(input.invoiceDate)
            : new Date(),
          dueDate: input.dueDate
            ? new Date(input.dueDate)
            : new Date(Date.now() + 15 * 86400000),
          ref: input.ref ?? null,
          sourceModel: input.sourceModel ?? null,
          sourceId: input.sourceId ?? null,
          amountUntaxed,
          amountTax,
          amountTotal,
          amountResidual: amountTotal,
          note: input.note ?? null,
          customFields: input.customFields as Prisma.InputJsonValue,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
          lines: { create: lineCreates },
        },
        include: {
          journal: true,
          lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
          payments: true,
        },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'account.move',
      resId: created.id,
      body: `Tạo hóa đơn nháp ${created.code} (${amountTotal.toLocaleString('vi-VN')} ₫).`,
    });

    return this.accounting.toMoveDto(created);
  }

  async createFromSaleOrder(saleOrderId: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const order = await this.prisma.saleOrder.findFirst({
      where: { id: saleOrderId, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!order) {
      throw new NotFoundException(`SaleOrder ${saleOrderId} not found`);
    }
    if (order.lines.length === 0) {
      throw new BadRequestException('Đơn bán hàng không có dòng sản phẩm nào.');
    }

    return this.createInvoice({
      moveType: 'out_invoice',
      partnerId: order.partnerId,
      ref: order.code,
      sourceModel: 'sale.order',
      sourceId: order.id,
      note: `Hóa đơn sinh từ đơn bán hàng ${order.code}`,
      lines: order.lines.map((l) => ({
        productId: l.productId,
        name: l.description,
        quantity: l.quantity,
        unitPrice: Math.round(l.unitPrice * (1 - l.discountPercent / 100)),
        taxRate: l.taxRate,
      })),
      customFields: {},
    });
  }

  async createFromSubscription(subscriptionId: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const sub = await this.prisma.subscription.findFirst({
      where: { id: subscriptionId, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!sub) {
      throw new NotFoundException(`Subscription ${subscriptionId} not found`);
    }

    return this.createInvoice({
      moveType: 'out_invoice',
      partnerId: sub.partnerId,
      ref: sub.code,
      sourceModel: 'subscription',
      sourceId: sub.id,
      note: `Hóa đơn định kỳ từ gói ${sub.code}`,
      lines: sub.lines.map((l) => ({
        productId: l.productId,
        name: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxRate: 10,
      })),
      customFields: {},
    });
  }

  async createFromRentalOrder(rentalOrderId: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const rental = await this.prisma.rentalOrder.findFirst({
      where: { id: rentalOrderId, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!rental) {
      throw new NotFoundException(`RentalOrder ${rentalOrderId} not found`);
    }

    const lines = rental.lines.map((l) => ({
      productId: l.productId,
      name: `${l.description} (Cho thuê)`,
      quantity: 1,
      unitPrice: l.subtotal,
      taxRate: 10,
    }));
    if (rental.lateFeeAmount > 0) {
      lines.push({
        productId: rental.lines[0]?.productId ?? null,
        name: 'Phí trả trễ cho thuê',
        quantity: 1,
        unitPrice: rental.lateFeeAmount,
        taxRate: 0,
      });
    }

    return this.createInvoice({
      moveType: 'out_invoice',
      partnerId: rental.partnerId,
      ref: rental.code,
      sourceModel: 'rental.order',
      sourceId: rental.id,
      note: `Hóa đơn cho thuê từ đơn ${rental.code}`,
      lines,
      customFields: {},
    });
  }

  async postInvoice(id: string): Promise<AccountMoveDto> {
    return this.accounting.postMove(id);
  }

  async cancelInvoice(id: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const move = await this.prisma.accountMove.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!move) throw new NotFoundException(`Invoice ${id} not found`);
    if (move.state === 'posted') {
      throw new BadRequestException(
        'Hóa đơn đã đăng không thể hủy trực tiếp; hãy dùng Đảo bút toán / Ghi có.',
      );
    }
    const updated = await this.prisma.accountMove.update({
      where: { id },
      data: { state: 'cancel', amountResidual: 0 },
      include: {
        journal: true,
        lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
        payments: true,
      },
    });
    return this.accounting.toMoveDto(updated);
  }

  async registerPayment(
    moveId: string,
    input: RegisterPaymentInput,
  ): Promise<{ invoice: AccountMoveDto; payment: AccountPaymentDto }> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    await this.accounting.ensureDefaultAccountsAndJournals(companyId);

    const result = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.accountMove.findFirst({
        where: { id: moveId, companyId, isArchived: false },
      });
      if (!invoice) throw new NotFoundException(`Invoice ${moveId} not found`);
      if (invoice.state !== 'posted') {
        throw new BadRequestException(
          'Chỉ có thể ghi nhận thanh toán cho hóa đơn đã đăng (posted).',
        );
      }
      if (invoice.amountResidual <= 0) {
        throw new BadRequestException('Hóa đơn này đã được thanh toán đủ.');
      }
      if (input.amount > invoice.amountResidual + 0.01) {
        throw new BadRequestException(
          `Số tiền thanh toán (${input.amount}) vượt quá công nợ còn lại (${invoice.amountResidual}).`,
        );
      }

      const journals = await tx.accountJournal.findMany({
        where: { companyId, journalType: { in: ['bank', 'cash'] } },
      });
      const payJournal =
        (input.journalId
          ? journals.find((j) => j.id === input.journalId)
          : undefined) ||
        journals.find((j) => j.journalType === 'bank') ||
        journals[0];

      if (!payJournal) {
        throw new BadRequestException('Chưa có sổ nhật ký Ngân hàng/Tiền mặt.');
      }

      const accounts = await tx.accountAccount.findMany({
        where: { companyId },
      });
      const byCode = new Map(accounts.map((a) => [a.code, a]));
      const liquidityAcc =
        (payJournal.defaultAccountId
          ? accounts.find((a) => a.id === payJournal.defaultAccountId)
          : undefined) ||
        byCode.get('112') ||
        byCode.get('111') ||
        accounts[0];
      const receivableAcc = byCode.get('131') || accounts[0];
      const payableAcc = byCode.get('331') || accounts[0];

      const isInbound =
        invoice.moveType === 'out_invoice' || invoice.moveType === 'in_refund';
      const payDate = input.paymentDate
        ? new Date(input.paymentDate)
        : new Date();

      const payMoveCode = await this.accounting.nextMoveCode(
        tx,
        companyId,
        isInbound ? 'PBNK' : 'POUT',
      );

      // Balanced Double-Entry Payment Move
      const paymentMove = await tx.accountMove.create({
        data: {
          companyId,
          code: payMoveCode,
          moveType: 'entry',
          state: 'posted',
          paymentState: 'paid',
          journalId: payJournal.id,
          partnerId: invoice.partnerId,
          invoiceDate: payDate,
          ref: input.ref || `Thanh toán ${invoice.code}`,
          amountUntaxed: input.amount,
          amountTax: 0,
          amountTotal: input.amount,
          amountResidual: 0,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
          lines: {
            create: isInbound
              ? [
                  {
                    accountId: liquidityAcc.id,
                    partnerId: invoice.partnerId,
                    name: `Thu tiền ${invoice.code}`,
                    debit: input.amount,
                    credit: 0,
                  },
                  {
                    accountId: receivableAcc.id,
                    partnerId: invoice.partnerId,
                    name: `Giảm công nợ ${invoice.code}`,
                    debit: 0,
                    credit: input.amount,
                  },
                ]
              : [
                  {
                    accountId: payableAcc.id,
                    partnerId: invoice.partnerId,
                    name: `Trả nợ ${invoice.code}`,
                    debit: input.amount,
                    credit: 0,
                  },
                  {
                    accountId: liquidityAcc.id,
                    partnerId: invoice.partnerId,
                    name: `Chi tiền ${invoice.code}`,
                    debit: 0,
                    credit: input.amount,
                  },
                ],
          },
        },
      });

      const payCount = await tx.accountPayment.count({ where: { companyId } });
      const payCode = `PAY/${new Date().getUTCFullYear()}/${String(payCount + 1).padStart(5, '0')}`;
      const payment = await tx.accountPayment.create({
        data: {
          companyId,
          code: payCode,
          moveId: invoice.id,
          journalId: payJournal.id,
          partnerId: invoice.partnerId,
          paymentType: isInbound ? 'inbound' : 'outbound',
          amount: input.amount,
          paymentDate: payDate,
          ref: input.ref ?? invoice.code,
          state: 'posted',
          paymentMoveId: paymentMove.id,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
        },
      });

      const nextResidual = Math.max(
        0,
        Math.round((invoice.amountResidual - input.amount) * 100) / 100,
      );
      const nextPaymentState = nextResidual <= 0.01 ? 'paid' : 'partial';

      const updatedInvoice = await tx.accountMove.update({
        where: { id: invoice.id },
        data: {
          amountResidual: nextResidual <= 0.01 ? 0 : nextResidual,
          paymentState: nextPaymentState,
          updatedBy: userId ?? null,
        },
        include: {
          journal: true,
          lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });

      return { updatedInvoice, payment };
    });

    await this.chatter.logSystemNote({
      resModel: 'account.move',
      resId: moveId,
      body: `Ghi nhận thanh toán ${input.amount.toLocaleString('vi-VN')} ₫ (${result.payment.code}). Còn lại: ${result.updatedInvoice.amountResidual.toLocaleString('vi-VN')} ₫.`,
    });

    return {
      invoice: this.accounting.toMoveDto(result.updatedInvoice),
      payment: {
        id: result.payment.id,
        companyId: result.payment.companyId,
        code: result.payment.code,
        moveId: result.payment.moveId,
        journalId: result.payment.journalId,
        partnerId: result.payment.partnerId,
        paymentType: result.payment.paymentType as 'inbound' | 'outbound',
        amount: result.payment.amount,
        paymentDate: result.payment.paymentDate.toISOString(),
        ref: result.payment.ref,
        state: result.payment.state as 'draft' | 'posted' | 'cancelled',
        paymentMoveId: result.payment.paymentMoveId,
      },
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
