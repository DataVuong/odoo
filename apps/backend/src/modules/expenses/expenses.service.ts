import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateExpenseInput,
  CreateExpenseSheetInput,
  ExpensePaidBy,
  ExpenseSheetState,
  ExpenseState,
  HrExpenseDto,
  HrExpenseSheetDto,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AccountingService } from '../accounting/accounting.service';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
    private readonly accounting: AccountingService,
  ) {}

  async listExpenses(filters: { state?: string }): Promise<HrExpenseDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.hrExpense.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.state ? { state: filters.state } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((e) => this.toExpenseDto(e));
  }

  async createExpense(input: CreateExpenseInput): Promise<HrExpenseDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    if (!userId) throw new BadRequestException('User context required');

    const created = await this.prisma.hrExpense.create({
      data: {
        companyId,
        name: input.name,
        employeeId: userId,
        category: input.category,
        date: input.date ? new Date(input.date) : new Date(),
        amount: input.amount,
        paidBy: input.paidBy,
        state: 'draft',
        receiptUrl: input.receiptUrl ?? null,
        documentFileId: input.documentFileId ?? null,
        description: input.description ?? null,
        createdBy: userId,
        updatedBy: userId,
      },
    });
    return this.toExpenseDto(created);
  }

  async listSheets(filters: { state?: string }): Promise<HrExpenseSheetDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.hrExpenseSheet.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.state ? { state: filters.state } : {}),
      },
      include: { expenses: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((s) => this.toSheetDto(s));
  }

  async createSheet(
    input: CreateExpenseSheetInput,
  ): Promise<HrExpenseSheetDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    if (!userId) throw new BadRequestException('User context required');

    const created = await this.prisma.$transaction(async (tx) => {
      const expenses = await tx.hrExpense.findMany({
        where: {
          id: { in: input.expenseIds },
          companyId,
          isArchived: false,
          sheetId: null,
        },
      });
      if (expenses.length !== input.expenseIds.length) {
        throw new BadRequestException(
          'Một số phiếu chi phí không tồn tại hoặc đã thuộc bảng kê khác.',
        );
      }

      const totalAmount = expenses.reduce((s, e) => s + e.amount, 0);
      const count = await tx.hrExpenseSheet.count({ where: { companyId } });
      const code = `EXP/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

      const sheet = await tx.hrExpenseSheet.create({
        data: {
          companyId,
          code,
          name: input.name,
          employeeId: userId,
          state: 'draft',
          totalAmount,
          note: input.note ?? null,
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await tx.hrExpense.updateMany({
        where: { id: { in: input.expenseIds } },
        data: { sheetId: sheet.id, state: 'reported' },
      });

      return tx.hrExpenseSheet.findUniqueOrThrow({
        where: { id: sheet.id },
        include: { expenses: true },
      });
    });

    return this.toSheetDto(created);
  }

  async submitSheet(id: string): Promise<HrExpenseSheetDto> {
    const companyId = this.requireCompanyId();
    const sheet = await this.prisma.hrExpenseSheet.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!sheet) throw new NotFoundException(`ExpenseSheet ${id} not found`);
    if (sheet.state !== 'draft') {
      throw new BadRequestException('Chỉ có thể nộp bảng kê ở trạng thái Nháp.');
    }

    const updated = await this.prisma.hrExpenseSheet.update({
      where: { id },
      data: { state: 'submitted' },
      include: { expenses: true },
    });
    await this.chatter.logSystemNote({
      resModel: 'hr.expense.sheet',
      resId: id,
      body: `Đã nộp bảng kê chi phí ${updated.code} chờ quản lý duyệt.`,
    });
    return this.toSheetDto(updated);
  }

  async approveSheet(id: string): Promise<HrExpenseSheetDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const sheet = await this.prisma.hrExpenseSheet.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!sheet) throw new NotFoundException(`ExpenseSheet ${id} not found`);
    if (sheet.state !== 'submitted' && sheet.state !== 'draft') {
      throw new BadRequestException('Bảng kê không ở trạng thái chờ duyệt.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.hrExpense.updateMany({
        where: { sheetId: id },
        data: { state: 'approved' },
      });
      return tx.hrExpenseSheet.update({
        where: { id },
        data: {
          state: 'approved',
          approvedBy: userId ?? null,
          approvedAt: new Date(),
        },
        include: { expenses: true },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'hr.expense.sheet',
      resId: id,
      body: `Quản lý đã phê duyệt bảng kê chi phí ${updated.code}.`,
    });
    return this.toSheetDto(updated);
  }

  async refuseSheet(id: string): Promise<HrExpenseSheetDto> {
    const companyId = this.requireCompanyId();
    const sheet = await this.prisma.hrExpenseSheet.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!sheet) throw new NotFoundException(`ExpenseSheet ${id} not found`);
    if (sheet.state === 'posted' || sheet.state === 'paid') {
      throw new BadRequestException('Không thể từ chối bảng kê đã đăng bút toán.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.hrExpense.updateMany({
        where: { sheetId: id },
        data: { state: 'refused' },
      });
      return tx.hrExpenseSheet.update({
        where: { id },
        data: { state: 'refused' },
        include: { expenses: true },
      });
    });
    return this.toSheetDto(updated);
  }

  async postSheetToAccounting(id: string): Promise<HrExpenseSheetDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    await this.accounting.ensureDefaultAccountsAndJournals(companyId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const sheet = await tx.hrExpenseSheet.findFirst({
        where: { id, companyId, isArchived: false },
        include: { expenses: true },
      });
      if (!sheet) throw new NotFoundException(`ExpenseSheet ${id} not found`);
      if (sheet.state !== 'approved') {
        throw new BadRequestException(
          'Bảng kê cần được Quản lý phê duyệt trước khi đăng bút toán kế toán.',
        );
      }

      const [accounts, journals] = await Promise.all([
        tx.accountAccount.findMany({ where: { companyId } }),
        tx.accountJournal.findMany({ where: { companyId } }),
      ]);
      const byCode = new Map(accounts.map((a) => [a.code, a]));
      const expenseAcc = byCode.get('642') || accounts[0];
      const payableAcc = byCode.get('331') || accounts[0];
      const cashAcc = byCode.get('111') || accounts[0];
      const journal =
        journals.find((j) => j.journalType === 'general') ||
        journals.find((j) => j.journalType === 'purchase') ||
        journals[0];

      const employeePaidTotal = sheet.expenses
        .filter((e) => e.paidBy === 'employee')
        .reduce((s, e) => s + e.amount, 0);
      const companyPaidTotal = sheet.expenses
        .filter((e) => e.paidBy === 'company')
        .reduce((s, e) => s + e.amount, 0);

      const moveLines: Array<{
        accountId: string;
        name: string;
        debit: number;
        credit: number;
      }> = sheet.expenses.map((e) => ({
        accountId: expenseAcc.id,
        name: `[${e.category}] ${e.name}`,
        debit: e.amount,
        credit: 0,
      }));

      if (employeePaidTotal > 0) {
        moveLines.push({
          accountId: payableAcc.id,
          name: `Phải trả hoàn ứng nhân viên (${sheet.code})`,
          debit: 0,
          credit: employeePaidTotal,
        });
      }
      if (companyPaidTotal > 0) {
        moveLines.push({
          accountId: cashAcc.id,
          name: `Công ty chi trực tiếp (${sheet.code})`,
          debit: 0,
          credit: companyPaidTotal,
        });
      }

      const moveCode = await this.accounting.nextMoveCode(tx, companyId, 'EXPJ');
      const move = await tx.accountMove.create({
        data: {
          companyId,
          code: moveCode,
          moveType: 'entry',
          state: 'posted',
          paymentState: employeePaidTotal > 0 ? 'not_paid' : 'paid',
          journalId: journal.id,
          invoiceDate: new Date(),
          ref: sheet.code,
          sourceModel: 'hr.expense.sheet',
          sourceId: sheet.id,
          amountUntaxed: sheet.totalAmount,
          amountTax: 0,
          amountTotal: sheet.totalAmount,
          amountResidual: employeePaidTotal,
          note: `Bút toán chi phí từ bảng kê ${sheet.code}: ${sheet.name}`,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
          lines: { create: moveLines },
        },
      });

      return tx.hrExpenseSheet.update({
        where: { id: sheet.id },
        data: {
          state: 'posted',
          accountingMoveId: move.id,
          updatedBy: userId ?? null,
        },
        include: { expenses: true },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'hr.expense.sheet',
      resId: id,
      body: `Kế toán đã đăng bút toán chi phí cho bảng kê ${updated.code}.`,
    });
    return this.toSheetDto(updated);
  }

  async paySheet(id: string): Promise<HrExpenseSheetDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    await this.accounting.ensureDefaultAccountsAndJournals(companyId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const sheet = await tx.hrExpenseSheet.findFirst({
        where: { id, companyId, isArchived: false },
        include: { expenses: true },
      });
      if (!sheet) throw new NotFoundException(`ExpenseSheet ${id} not found`);
      if (sheet.state !== 'posted') {
        throw new BadRequestException(
          'Bảng kê cần được Kế toán đăng bút toán trước khi hoàn tiền.',
        );
      }

      const employeePaidTotal = sheet.expenses
        .filter((e) => e.paidBy === 'employee')
        .reduce((s, e) => s + e.amount, 0);

      let paymentMoveId: string | null = null;
      if (employeePaidTotal > 0) {
        const [accounts, journals] = await Promise.all([
          tx.accountAccount.findMany({ where: { companyId } }),
          tx.accountJournal.findMany({ where: { companyId } }),
        ]);
        const byCode = new Map(accounts.map((a) => [a.code, a]));
        const payableAcc = byCode.get('331') || accounts[0];
        const bankAcc = byCode.get('112') || byCode.get('111') || accounts[0];
        const bankJournal =
          journals.find((j) => j.journalType === 'bank') ||
          journals.find((j) => j.journalType === 'cash') ||
          journals[0];

        const payCode = await this.accounting.nextMoveCode(
          tx,
          companyId,
          'EXPP',
        );
        const payMove = await tx.accountMove.create({
          data: {
            companyId,
            code: payCode,
            moveType: 'entry',
            state: 'posted',
            paymentState: 'paid',
            journalId: bankJournal.id,
            invoiceDate: new Date(),
            ref: `Hoàn ứng ${sheet.code}`,
            sourceModel: 'hr.expense.sheet',
            sourceId: sheet.id,
            amountUntaxed: employeePaidTotal,
            amountTax: 0,
            amountTotal: employeePaidTotal,
            amountResidual: 0,
            createdBy: userId ?? null,
            updatedBy: userId ?? null,
            lines: {
              create: [
                {
                  accountId: payableAcc.id,
                  name: `Thanh toán hoàn ứng ${sheet.code}`,
                  debit: employeePaidTotal,
                  credit: 0,
                },
                {
                  accountId: bankAcc.id,
                  name: `Chuyển khoản hoàn ứng ${sheet.code}`,
                  debit: 0,
                  credit: employeePaidTotal,
                },
              ],
            },
          },
        });
        paymentMoveId = payMove.id;
      }

      await tx.hrExpense.updateMany({
        where: { sheetId: sheet.id },
        data: { state: 'done' },
      });

      return tx.hrExpenseSheet.update({
        where: { id: sheet.id },
        data: {
          state: 'paid',
          paymentMoveId,
          updatedBy: userId ?? null,
        },
        include: { expenses: true },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'hr.expense.sheet',
      resId: id,
      body: `Đã hoàn tiền bảng kê chi phí ${updated.code}.`,
    });
    return this.toSheetDto(updated);
  }

  private toExpenseDto(
    e: Prisma.HrExpenseGetPayload<Record<string, never>>,
  ): HrExpenseDto {
    return {
      id: e.id,
      companyId: e.companyId,
      name: e.name,
      employeeId: e.employeeId,
      sheetId: e.sheetId,
      category: e.category,
      date: e.date.toISOString(),
      amount: e.amount,
      paidBy: e.paidBy as ExpensePaidBy,
      state: e.state as ExpenseState,
      receiptUrl: e.receiptUrl,
      documentFileId: e.documentFileId,
      description: e.description,
      createdAt: e.createdAt.toISOString(),
    };
  }

  private toSheetDto(
    s: Prisma.HrExpenseSheetGetPayload<{ include: { expenses: true } }>,
  ): HrExpenseSheetDto {
    return {
      id: s.id,
      companyId: s.companyId,
      code: s.code,
      name: s.name,
      employeeId: s.employeeId,
      state: s.state as ExpenseSheetState,
      totalAmount: s.totalAmount,
      accountingMoveId: s.accountingMoveId,
      paymentMoveId: s.paymentMoveId,
      approvedBy: s.approvedBy,
      approvedAt: s.approvedAt ? s.approvedAt.toISOString() : null,
      note: s.note,
      expenses: s.expenses.map((e) => this.toExpenseDto(e)),
      createdAt: s.createdAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
