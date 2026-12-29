import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AccountAccountDto,
  AccountJournalDto,
  AccountMoveDto,
  AccountMoveState,
  AccountMoveType,
  AccountType,
  AgedPartnerRowDto,
  BalanceSheetReportDto,
  BankStatementDto,
  CreateAccountInput,
  CreateJournalEntryInput,
  CreateJournalInput,
  ImportBankStatementInput,
  JournalType,
  PaymentState,
  PnlReportDto,
  ReconcileBankLineInput,
  TrialBalanceRowDto,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

const DEFAULT_ACCOUNTS: Array<{
  code: string;
  name: string;
  accountType: AccountType;
  reconcile: boolean;
}> = [
  { code: '111', name: 'Tiền mặt', accountType: 'asset', reconcile: false },
  { code: '112', name: 'Tiền gửi ngân hàng', accountType: 'asset', reconcile: false },
  { code: '131', name: 'Phải thu khách hàng', accountType: 'asset', reconcile: true },
  { code: '133', name: 'Thuế GTGT được khấu trừ', accountType: 'asset', reconcile: false },
  { code: '331', name: 'Phải trả người bán', accountType: 'liability', reconcile: true },
  { code: '3331', name: 'Thuế GTGT phải nộp', accountType: 'liability', reconcile: false },
  { code: '411', name: 'Vốn đầu tư của chủ sở hữu', accountType: 'equity', reconcile: false },
  { code: '511', name: 'Doanh thu bán hàng và cung cấp dịch vụ', accountType: 'income', reconcile: false },
  { code: '632', name: 'Giá vốn hàng bán', accountType: 'expense', reconcile: false },
  { code: '642', name: 'Chi phí quản lý doanh nghiệp', accountType: 'expense', reconcile: false },
  { code: '811', name: 'Chi phí khác', accountType: 'expense', reconcile: false },
];

const DEFAULT_JOURNALS: Array<{
  code: string;
  name: string;
  journalType: JournalType;
  defaultAccountCode: string;
}> = [
  { code: 'SALE', name: 'Nhật ký Bán hàng', journalType: 'sale', defaultAccountCode: '511' },
  { code: 'PURCH', name: 'Nhật ký Mua hàng', journalType: 'purchase', defaultAccountCode: '642' },
  { code: 'BANK', name: 'Ngân hàng', journalType: 'bank', defaultAccountCode: '112' },
  { code: 'CASH', name: 'Tiền mặt', journalType: 'cash', defaultAccountCode: '111' },
  { code: 'MISC', name: 'Nhật ký Tổng hợp', journalType: 'general', defaultAccountCode: '642' },
];

@Injectable()
export class AccountingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
  ) {}

  async ensureDefaultAccountsAndJournals(companyId: string): Promise<void> {
    const existingCount = await this.prisma.accountAccount.count({
      where: { companyId },
    });
    if (existingCount === 0) {
      for (const acc of DEFAULT_ACCOUNTS) {
        await this.prisma.accountAccount.upsert({
          where: { companyId_code: { companyId, code: acc.code } },
          update: {},
          create: { companyId, ...acc },
        });
      }
    }

    const journalCount = await this.prisma.accountJournal.count({
      where: { companyId },
    });
    if (journalCount === 0) {
      const accounts = await this.prisma.accountAccount.findMany({
        where: { companyId },
      });
      const byCode = new Map(accounts.map((a) => [a.code, a.id]));
      for (const j of DEFAULT_JOURNALS) {
        await this.prisma.accountJournal.upsert({
          where: { companyId_code: { companyId, code: j.code } },
          update: {},
          create: {
            companyId,
            code: j.code,
            name: j.name,
            journalType: j.journalType,
            defaultAccountId: byCode.get(j.defaultAccountCode) ?? null,
          },
        });
      }
    }
  }

  async listAccounts(): Promise<AccountAccountDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultAccountsAndJournals(companyId);
    const rows = await this.prisma.accountAccount.findMany({
      where: { companyId, isArchived: false },
      orderBy: { code: 'asc' },
    });
    return rows.map((a) => ({
      id: a.id,
      companyId: a.companyId,
      code: a.code,
      name: a.name,
      accountType: a.accountType as AccountType,
      reconcile: a.reconcile,
    }));
  }

  async createAccount(input: CreateAccountInput): Promise<AccountAccountDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.accountAccount.findUnique({
      where: { companyId_code: { companyId, code: input.code } },
    });
    if (existing) {
      throw new ConflictException(`Mã tài khoản ${input.code} đã tồn tại.`);
    }
    const row = await this.prisma.accountAccount.create({
      data: {
        companyId,
        code: input.code,
        name: input.name,
        accountType: input.accountType,
        reconcile: input.reconcile,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      name: row.name,
      accountType: row.accountType as AccountType,
      reconcile: row.reconcile,
    };
  }

  async listJournals(): Promise<AccountJournalDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultAccountsAndJournals(companyId);
    const rows = await this.prisma.accountJournal.findMany({
      where: { companyId, isArchived: false },
      orderBy: { code: 'asc' },
    });
    return rows.map((j) => ({
      id: j.id,
      companyId: j.companyId,
      code: j.code,
      name: j.name,
      journalType: j.journalType as JournalType,
      defaultAccountId: j.defaultAccountId,
    }));
  }

  async createJournal(input: CreateJournalInput): Promise<AccountJournalDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const row = await this.prisma.accountJournal.create({
      data: {
        companyId,
        code: input.code.toUpperCase(),
        name: input.name,
        journalType: input.journalType,
        defaultAccountId: input.defaultAccountId ?? null,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      name: row.name,
      journalType: row.journalType as JournalType,
      defaultAccountId: row.defaultAccountId,
    };
  }

  async nextMoveCode(
    tx: Prisma.TransactionClient,
    companyId: string,
    prefix: string,
  ): Promise<string> {
    const year = new Date().getUTCFullYear();
    const count = await tx.accountMove.count({
      where: { companyId, code: { startsWith: `${prefix}/${year}/` } },
    });
    let seq = count + 1;
    while (true) {
      const candidate = `${prefix}/${year}/${String(seq).padStart(5, '0')}`;
      const exists = await tx.accountMove.findUnique({
        where: { companyId_code: { companyId, code: candidate } },
        select: { id: true },
      });
      if (!exists) return candidate;
      seq += 1;
    }
  }

  async listMoves(filters: {
    moveType?: string;
    state?: string;
    partnerId?: string;
    sourceModel?: string;
    sourceId?: string;
  }): Promise<AccountMoveDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultAccountsAndJournals(companyId);
    const rows = await this.prisma.accountMove.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.moveType ? { moveType: filters.moveType } : {}),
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
    return rows.map((r) => this.toMoveDto(r));
  }

  async getMoveById(id: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.accountMove.findFirst({
      where: { id, companyId, isArchived: false },
      include: {
        journal: true,
        lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!row) throw new NotFoundException(`AccountMove ${id} not found`);
    return this.toMoveDto(row);
  }

  async createJournalEntry(
    input: CreateJournalEntryInput,
  ): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    await this.ensureDefaultAccountsAndJournals(companyId);

    const totalDebit = input.lines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = input.lines.reduce((s, l) => s + l.credit, 0);

    const created = await this.prisma.$transaction(async (tx) => {
      const code = await this.nextMoveCode(tx, companyId, 'MISC');
      return tx.accountMove.create({
        data: {
          companyId,
          code,
          moveType: 'entry',
          state: 'draft',
          paymentState: 'paid',
          journalId: input.journalId,
          invoiceDate: input.invoiceDate
            ? new Date(input.invoiceDate)
            : new Date(),
          ref: input.ref ?? null,
          note: input.note ?? null,
          amountUntaxed: Math.max(totalDebit, totalCredit),
          amountTax: 0,
          amountTotal: Math.max(totalDebit, totalCredit),
          amountResidual: 0,
          customFields: input.customFields as Prisma.InputJsonValue,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
          lines: {
            create: input.lines.map((l) => ({
              accountId: l.accountId,
              partnerId: l.partnerId ?? null,
              name: l.name,
              quantity: 1,
              unitPrice: l.debit || l.credit,
              taxRate: 0,
              debit: l.debit,
              credit: l.credit,
            })),
          },
        },
        include: {
          journal: true,
          lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
          payments: true,
        },
      });
    });

    return this.toMoveDto(created);
  }

  async updateJournalEntry(
    id: string,
    input: Partial<CreateJournalEntryInput>,
  ): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.accountMove.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`AccountMove ${id} not found`);
    if (existing.state === 'posted') {
      throw new BadRequestException(
        'Không thể sửa bút toán đã đăng (posted). Vui lòng dùng chức năng Đảo bút toán.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.lines) {
        await tx.accountMoveLine.deleteMany({ where: { moveId: id } });
      }
      const totalDebit = input.lines
        ? input.lines.reduce((s, l) => s + l.debit, 0)
        : existing.amountTotal;
      return tx.accountMove.update({
        where: { id },
        data: {
          ...(input.journalId ? { journalId: input.journalId } : {}),
          ...(input.ref !== undefined ? { ref: input.ref } : {}),
          ...(input.note !== undefined ? { note: input.note } : {}),
          ...(input.lines
            ? {
                amountUntaxed: totalDebit,
                amountTotal: totalDebit,
                lines: {
                  create: input.lines.map((l) => ({
                    accountId: l.accountId,
                    partnerId: l.partnerId ?? null,
                    name: l.name,
                    quantity: 1,
                    unitPrice: l.debit || l.credit,
                    taxRate: 0,
                    debit: l.debit,
                    credit: l.credit,
                  })),
                },
              }
            : {}),
          updatedBy: userId ?? null,
        },
        include: {
          journal: true,
          lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
          payments: true,
        },
      });
    });

    return this.toMoveDto(updated);
  }

  async deleteMove(id: string): Promise<{ deleted: true }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.accountMove.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`AccountMove ${id} not found`);
    if (existing.state === 'posted') {
      throw new BadRequestException(
        'Không thể xóa bút toán đã đăng (posted). Vui lòng dùng chức năng Đảo bút toán.',
      );
    }
    await this.prisma.accountMove.update({
      where: { id },
      data: { isArchived: true, state: 'cancel' },
    });
    return { deleted: true };
  }

  async postMove(id: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const posted = await this.prisma.$transaction(async (tx) => {
      const move = await tx.accountMove.findFirst({
        where: { id, companyId, isArchived: false },
        include: { lines: true },
      });
      if (!move) throw new NotFoundException(`AccountMove ${id} not found`);
      if (move.state !== 'draft') {
        throw new BadRequestException(
          `Chỉ có thể đăng bút toán ở trạng thái Nháp (hiện tại: ${move.state}).`,
        );
      }
      if (move.lines.length < 2) {
        throw new BadRequestException(
          'Bút toán kép phải có ít nhất 2 dòng (Nợ và Có).',
        );
      }

      const sumDebit = move.lines.reduce((s, l) => s + l.debit, 0);
      const sumCredit = move.lines.reduce((s, l) => s + l.credit, 0);
      if (Math.abs(sumDebit - sumCredit) > 0.01) {
        throw new BadRequestException(
          `Bút toán không cân bằng Nợ = Có (Nợ: ${sumDebit.toLocaleString('vi-VN')}, Có: ${sumCredit.toLocaleString('vi-VN')}).`,
        );
      }

      return tx.accountMove.update({
        where: { id },
        data: {
          state: 'posted',
          updatedBy: userId ?? null,
        },
        include: {
          journal: true,
          lines: { include: { account: true }, orderBy: { createdAt: 'asc' } },
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'account.move',
      resId: posted.id,
      body: `Đã đăng bút toán ${posted.code} vào sổ cái (Nợ = Có).`,
    });

    return this.toMoveDto(posted);
  }

  async reverseMove(id: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const reversal = await this.prisma.$transaction(async (tx) => {
      const orig = await tx.accountMove.findFirst({
        where: { id, companyId, isArchived: false },
        include: { lines: true },
      });
      if (!orig) throw new NotFoundException(`AccountMove ${id} not found`);
      if (orig.state !== 'posted') {
        throw new BadRequestException(
          'Chỉ có thể đảo bút toán đã đăng (posted).',
        );
      }

      const code = await this.nextMoveCode(tx, companyId, 'REV');
      const revMoveType =
        orig.moveType === 'out_invoice'
          ? 'out_refund'
          : orig.moveType === 'in_invoice'
            ? 'in_refund'
            : 'entry';

      return tx.accountMove.create({
        data: {
          companyId,
          code,
          moveType: revMoveType,
          state: 'posted',
          paymentState: 'paid',
          journalId: orig.journalId,
          partnerId: orig.partnerId,
          invoiceDate: new Date(),
          ref: `Đảo bút toán ${orig.code}`,
          reversalOfId: orig.id,
          amountUntaxed: orig.amountUntaxed,
          amountTax: orig.amountTax,
          amountTotal: orig.amountTotal,
          amountResidual: 0,
          note: `Bút toán đảo tự động của ${orig.code}`,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
          lines: {
            create: orig.lines.map((l) => ({
              accountId: l.accountId,
              partnerId: l.partnerId,
              productId: l.productId,
              name: `[Đảo] ${l.name}`,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              taxRate: l.taxRate,
              debit: l.credit,
              credit: l.debit,
            })),
          },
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
      resId: id,
      body: `Đã tạo bút toán đảo ${reversal.code}.`,
    });

    return this.toMoveDto(reversal);
  }

  // ==================== BANK RECONCILIATION ====================

  async listBankStatements(): Promise<BankStatementDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.bankStatement.findMany({
      where: { companyId, isArchived: false },
      include: { lines: { orderBy: { date: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((s) => this.toStatementDto(s));
  }

  async importBankStatement(
    input: ImportBankStatementInput,
  ): Promise<BankStatementDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const rawLines = input.csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (rawLines.length === 0) {
      throw new BadRequestException('Nội dung CSV sao kê trống.');
    }

    const parsedLines: Array<{
      date: Date;
      label: string;
      partnerName: string | null;
      amount: number;
      ref: string | null;
    }> = [];

    for (let i = 0; i < rawLines.length; i += 1) {
      const cols = rawLines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      // Skip header row
      if (i === 0 && /date|ngày/i.test(cols[0])) continue;
      if (cols.length < 3) continue;
      const dateVal = new Date(cols[0]);
      const label = cols[1] || 'Giao dịch ngân hàng';
      const amountCol = cols.length >= 4 ? cols[3] : cols[2];
      const partnerCol = cols.length >= 4 ? cols[2] : null;
      const refCol = cols.length >= 5 ? cols[4] : null;
      const amount = Number(amountCol.replace(/[^0-9.-]/g, ''));
      if (Number.isNaN(amount)) continue;

      parsedLines.push({
        date: Number.isNaN(dateVal.getTime()) ? new Date() : dateVal,
        label,
        partnerName: partnerCol || null,
        amount,
        ref: refCol || null,
      });
    }

    if (parsedLines.length === 0) {
      throw new BadRequestException(
        'Không đọc được dòng giao dịch nào từ CSV (định dạng: date,label,partner,amount,ref).',
      );
    }

    const totalDelta = parsedLines.reduce((s, l) => s + l.amount, 0);
    const created = await this.prisma.bankStatement.create({
      data: {
        companyId,
        name: input.name,
        journalId: input.journalId,
        date: input.date ? new Date(input.date) : new Date(),
        balanceStart: input.balanceStart,
        balanceEnd: input.balanceStart + totalDelta,
        state: 'open',
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        lines: {
          create: parsedLines,
        },
      },
      include: { lines: { orderBy: { date: 'asc' } } },
    });

    return this.toStatementDto(created);
  }

  async autoReconcileStatement(statementId: string): Promise<BankStatementDto> {
    const companyId = this.requireCompanyId();
    const statement = await this.prisma.bankStatement.findFirst({
      where: { id: statementId, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!statement) {
      throw new NotFoundException(`BankStatement ${statementId} not found`);
    }

    const [payments, invoices] = await Promise.all([
      this.prisma.accountPayment.findMany({
        where: { companyId, state: 'posted', isArchived: false },
      }),
      this.prisma.accountMove.findMany({
        where: {
          companyId,
          state: 'posted',
          moveType: { in: ['out_invoice', 'in_invoice'] },
          isArchived: false,
        },
      }),
    ]);

    await this.prisma.$transaction(async (tx) => {
      for (const line of statement.lines) {
        if (line.isReconciled) continue;
        const absAmount = Math.abs(line.amount);

        // Try match by ref or exact amount against posted payments first
        const matchedPay = payments.find(
          (p) =>
            (line.ref &&
              (p.code === line.ref || (p.ref && p.ref.includes(line.ref)))) ||
            Math.abs(p.amount - absAmount) < 0.01,
        );
        if (matchedPay) {
          await tx.bankStatementLine.update({
            where: { id: line.id },
            data: {
              isReconciled: true,
              matchedPaymentId: matchedPay.id,
              matchedMoveId: matchedPay.moveId ?? null,
            },
          });
          continue;
        }

        // Fallback: match against posted invoice code or total
        const matchedInv = invoices.find(
          (inv) =>
            (line.ref && inv.code.includes(line.ref)) ||
            Math.abs(inv.amountTotal - absAmount) < 0.01,
        );
        if (matchedInv) {
          await tx.bankStatementLine.update({
            where: { id: line.id },
            data: {
              isReconciled: true,
              matchedMoveId: matchedInv.id,
            },
          });
        }
      }
    });

    const refreshed = await this.prisma.bankStatement.findUniqueOrThrow({
      where: { id: statementId },
      include: { lines: { orderBy: { date: 'asc' } } },
    });
    return this.toStatementDto(refreshed);
  }

  async reconcileBankLine(
    lineId: string,
    input: ReconcileBankLineInput,
  ): Promise<BankStatementDto> {
    const companyId = this.requireCompanyId();
    const line = await this.prisma.bankStatementLine.findUnique({
      where: { id: lineId },
      include: { statement: true },
    });
    if (!line || line.statement.companyId !== companyId) {
      throw new NotFoundException(`BankStatementLine ${lineId} not found`);
    }

    await this.prisma.bankStatementLine.update({
      where: { id: lineId },
      data: {
        isReconciled: Boolean(input.matchedPaymentId || input.matchedMoveId),
        matchedPaymentId: input.matchedPaymentId ?? null,
        matchedMoveId: input.matchedMoveId ?? null,
      },
    });

    const refreshed = await this.prisma.bankStatement.findUniqueOrThrow({
      where: { id: line.statementId },
      include: { lines: { orderBy: { date: 'asc' } } },
    });
    return this.toStatementDto(refreshed);
  }

  // ==================== FINANCIAL REPORTS ====================

  async getTrialBalance(
    from?: string,
    to?: string,
  ): Promise<TrialBalanceRowDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultAccountsAndJournals(companyId);

    const [accounts, lines] = await Promise.all([
      this.prisma.accountAccount.findMany({
        where: { companyId, isArchived: false },
        orderBy: { code: 'asc' },
      }),
      this.prisma.accountMoveLine.findMany({
        where: {
          move: {
            companyId,
            state: 'posted',
            isArchived: false,
            ...(from || to
              ? {
                  invoiceDate: {
                    ...(from ? { gte: new Date(from) } : {}),
                    ...(to ? { lte: new Date(to) } : {}),
                  },
                }
              : {}),
          },
        },
        select: { accountId: true, debit: true, credit: true },
      }),
    ]);

    const agg = new Map<string, { debit: number; credit: number }>();
    for (const l of lines) {
      const cur = agg.get(l.accountId) || { debit: 0, credit: 0 };
      cur.debit += l.debit;
      cur.credit += l.credit;
      agg.set(l.accountId, cur);
    }

    return accounts.map((a) => {
      const t = agg.get(a.id) || { debit: 0, credit: 0 };
      const balance =
        a.accountType === 'asset' || a.accountType === 'expense'
          ? t.debit - t.credit
          : t.credit - t.debit;
      return {
        accountId: a.id,
        code: a.code,
        name: a.name,
        accountType: a.accountType as AccountType,
        debit: Math.round(t.debit * 100) / 100,
        credit: Math.round(t.credit * 100) / 100,
        balance: Math.round(balance * 100) / 100,
      };
    });
  }

  async getPnl(from?: string, to?: string): Promise<PnlReportDto> {
    const tb = await this.getTrialBalance(from, to);
    const incomeRows = tb.filter((r) => r.accountType === 'income');
    const expenseRows = tb.filter((r) => r.accountType === 'expense');
    const totalIncome = incomeRows.reduce((s, r) => s + r.balance, 0);
    const totalExpense = expenseRows.reduce((s, r) => s + r.balance, 0);
    return {
      from: from ?? null,
      to: to ?? null,
      incomeRows,
      expenseRows,
      totalIncome: Math.round(totalIncome * 100) / 100,
      totalExpense: Math.round(totalExpense * 100) / 100,
      netProfit: Math.round((totalIncome - totalExpense) * 100) / 100,
    };
  }

  async getBalanceSheet(asOf?: string): Promise<BalanceSheetReportDto> {
    const tb = await this.getTrialBalance(undefined, asOf);
    const assets = tb.filter((r) => r.accountType === 'asset');
    const liabilities = tb.filter((r) => r.accountType === 'liability');
    const equity = tb.filter((r) => r.accountType === 'equity');
    const totalIncome = tb
      .filter((r) => r.accountType === 'income')
      .reduce((s, r) => s + r.balance, 0);
    const totalExpense = tb
      .filter((r) => r.accountType === 'expense')
      .reduce((s, r) => s + r.balance, 0);
    const currentEarnings = Math.round((totalIncome - totalExpense) * 100) / 100;

    const totalAssets =
      Math.round(assets.reduce((s, r) => s + r.balance, 0) * 100) / 100;
    const totalLiabilitiesAndEquity =
      Math.round(
        (liabilities.reduce((s, r) => s + r.balance, 0) +
          equity.reduce((s, r) => s + r.balance, 0) +
          currentEarnings) *
          100,
      ) / 100;

    return {
      asOf: asOf ?? null,
      assets,
      liabilities,
      equity,
      currentEarnings,
      totalAssets,
      totalLiabilitiesAndEquity,
    };
  }

  async getGeneralLedger(filters: {
    accountId?: string;
    from?: string;
    to?: string;
  }) {
    const companyId = this.requireCompanyId();
    const lines = await this.prisma.accountMoveLine.findMany({
      where: {
        ...(filters.accountId ? { accountId: filters.accountId } : {}),
        move: {
          companyId,
          state: 'posted',
          isArchived: false,
          ...(filters.from || filters.to
            ? {
                invoiceDate: {
                  ...(filters.from ? { gte: new Date(filters.from) } : {}),
                  ...(filters.to ? { lte: new Date(filters.to) } : {}),
                },
              }
            : {}),
        },
      },
      include: {
        account: true,
        move: { select: { id: true, code: true, invoiceDate: true, ref: true } },
      },
      orderBy: [{ move: { invoiceDate: 'asc' } }, { createdAt: 'asc' }],
    });

    let running = 0;
    return lines.map((l) => {
      running += l.debit - l.credit;
      return {
        lineId: l.id,
        moveId: l.move.id,
        moveCode: l.move.code,
        date: l.move.invoiceDate.toISOString(),
        accountCode: l.account.code,
        accountName: l.account.name,
        label: l.name,
        ref: l.move.ref,
        debit: l.debit,
        credit: l.credit,
        runningBalance: Math.round(running * 100) / 100,
      };
    });
  }

  async getAgedReport(
    type: 'receivable' | 'payable',
    asOf?: string,
  ): Promise<AgedPartnerRowDto[]> {
    const companyId = this.requireCompanyId();
    const refDate = asOf ? new Date(asOf) : new Date();
    const moveType = type === 'receivable' ? 'out_invoice' : 'in_invoice';

    const [moves, partners] = await Promise.all([
      this.prisma.accountMove.findMany({
        where: {
          companyId,
          moveType,
          state: 'posted',
          amountResidual: { gt: 0 },
          isArchived: false,
        },
      }),
      this.prisma.resPartner.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);

    const partnerMap = new Map(partners.map((p) => [p.id, p.name]));
    const rows = new Map<string, AgedPartnerRowDto>();

    for (const m of moves) {
      const pid = m.partnerId || 'unknown';
      const entry = rows.get(pid) || {
        partnerId: pid,
        partnerName: partnerMap.get(pid) || 'Khách lẻ',
        current: 0,
        days1To30: 0,
        days31To60: 0,
        days61To90: 0,
        over90: 0,
        total: 0,
      };

      const due = m.dueDate ?? m.invoiceDate;
      const diffDays = Math.floor(
        (refDate.getTime() - due.getTime()) / 86400000,
      );

      if (diffDays <= 0) entry.current += m.amountResidual;
      else if (diffDays <= 30) entry.days1To30 += m.amountResidual;
      else if (diffDays <= 60) entry.days31To60 += m.amountResidual;
      else if (diffDays <= 90) entry.days61To90 += m.amountResidual;
      else entry.over90 += m.amountResidual;

      entry.total += m.amountResidual;
      rows.set(pid, entry);
    }

    return Array.from(rows.values());
  }

  // Helper used by Spreadsheet =ERP.ACCOUNT_BALANCE(...)
  async getAccountBalanceForFormula(
    companyId: string,
    accountCode: string,
    from?: string,
    to?: string,
  ): Promise<number> {
    const account = await this.prisma.accountAccount.findFirst({
      where: { companyId, code: accountCode, isArchived: false },
    });
    if (!account) return 0;

    const lines = await this.prisma.accountMoveLine.findMany({
      where: {
        accountId: account.id,
        move: {
          companyId,
          state: 'posted',
          isArchived: false,
          ...(from || to
            ? {
                invoiceDate: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {}),
        },
      },
      select: { debit: true, credit: true },
    });

    const debit = lines.reduce((s, l) => s + l.debit, 0);
    const credit = lines.reduce((s, l) => s + l.credit, 0);
    const bal =
      account.accountType === 'asset' || account.accountType === 'expense'
        ? debit - credit
        : credit - debit;
    return Math.round(bal * 100) / 100;
  }

  toMoveDto(
    row: Prisma.AccountMoveGetPayload<{
      include: {
        journal: true;
        lines: { include: { account: true } };
        payments: true;
      };
    }>,
  ): AccountMoveDto {
    const now = Date.now();
    const isOverdue =
      row.state === 'posted' &&
      row.amountResidual > 0 &&
      row.dueDate !== null &&
      row.dueDate.getTime() < now;

    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      moveType: row.moveType as AccountMoveType,
      state: row.state as AccountMoveState,
      paymentState: row.paymentState as PaymentState,
      journalId: row.journalId,
      journalName: row.journal.name,
      partnerId: row.partnerId,
      invoiceDate: row.invoiceDate.toISOString(),
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
      isOverdue,
      ref: row.ref,
      sourceModel: row.sourceModel,
      sourceId: row.sourceId,
      reversalOfId: row.reversalOfId,
      amountUntaxed: row.amountUntaxed,
      amountTax: row.amountTax,
      amountTotal: row.amountTotal,
      amountResidual: row.amountResidual,
      note: row.note,
      lines: row.lines.map((l) => ({
        id: l.id,
        moveId: l.moveId,
        accountId: l.accountId,
        accountCode: l.account.code,
        accountName: l.account.name,
        partnerId: l.partnerId,
        productId: l.productId,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        debit: l.debit,
        credit: l.credit,
        reconciled: l.reconciled,
      })),
      payments: row.payments.map((p) => ({
        id: p.id,
        companyId: p.companyId,
        code: p.code,
        moveId: p.moveId,
        journalId: p.journalId,
        partnerId: p.partnerId,
        paymentType: p.paymentType as 'inbound' | 'outbound',
        amount: p.amount,
        paymentDate: p.paymentDate.toISOString(),
        ref: p.ref,
        state: p.state as 'draft' | 'posted' | 'cancelled',
        paymentMoveId: p.paymentMoveId,
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toStatementDto(
    s: Prisma.BankStatementGetPayload<{ include: { lines: true } }>,
  ): BankStatementDto {
    return {
      id: s.id,
      companyId: s.companyId,
      name: s.name,
      journalId: s.journalId,
      date: s.date.toISOString(),
      balanceStart: s.balanceStart,
      balanceEnd: s.balanceEnd,
      state: s.state as 'open' | 'posted',
      lines: s.lines.map((l) => ({
        id: l.id,
        statementId: l.statementId,
        date: l.date.toISOString(),
        label: l.label,
        partnerName: l.partnerName,
        amount: l.amount,
        ref: l.ref,
        isReconciled: l.isReconciled,
        matchedPaymentId: l.matchedPaymentId,
        matchedMoveId: l.matchedMoveId,
      })),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
