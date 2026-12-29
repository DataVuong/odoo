import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateAccountSchema,
  CreateJournalEntrySchema,
  CreateJournalSchema,
  ImportBankStatementSchema,
  ReconcileBankLineSchema,
  type AccountAccountDto,
  type AccountJournalDto,
  type AccountMoveDto,
  type AgedPartnerRowDto,
  type BalanceSheetReportDto,
  type BankStatementDto,
  type PnlReportDto,
  type TrialBalanceRowDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { AccountingService } from './accounting.service';

@RequireModule('accounting')
@Controller('accounting')
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  @Get('accounts')
  @RequirePermission('accounting.account_move.read')
  listAccounts(): Promise<AccountAccountDto[]> {
    return this.accountingService.listAccounts();
  }

  @Post('accounts')
  @RequirePermission('accounting.account_move.create')
  createAccount(@Body() body: unknown): Promise<AccountAccountDto> {
    const parsed = CreateAccountSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.accountingService.createAccount(parsed.data);
  }

  @Get('journals')
  @RequirePermission('accounting.account_move.read')
  listJournals(): Promise<AccountJournalDto[]> {
    return this.accountingService.listJournals();
  }

  @Post('journals')
  @RequirePermission('accounting.account_move.create')
  createJournal(@Body() body: unknown): Promise<AccountJournalDto> {
    const parsed = CreateJournalSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.accountingService.createJournal(parsed.data);
  }

  @Get('moves')
  @RequirePermission('accounting.account_move.read')
  listMoves(
    @Query('moveType') moveType?: string,
    @Query('state') state?: string,
    @Query('partnerId') partnerId?: string,
  ): Promise<AccountMoveDto[]> {
    return this.accountingService.listMoves({ moveType, state, partnerId });
  }

  @Get('moves/:id')
  @RequirePermission('accounting.account_move.read')
  getMove(@Param('id') id: string): Promise<AccountMoveDto> {
    return this.accountingService.getMoveById(id);
  }

  @Post('moves')
  @RequirePermission('accounting.account_move.create')
  createMove(@Body() body: unknown): Promise<AccountMoveDto> {
    const parsed = CreateJournalEntrySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.accountingService.createJournalEntry(parsed.data);
  }

  @Patch('moves/:id')
  @RequirePermission('accounting.account_move.write')
  updateMove(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AccountMoveDto> {
    const parsed = CreateJournalEntrySchema.partial().safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.accountingService.updateJournalEntry(id, parsed.data);
  }

  @Delete('moves/:id')
  @RequirePermission('accounting.account_move.delete')
  deleteMove(@Param('id') id: string): Promise<{ deleted: true }> {
    return this.accountingService.deleteMove(id);
  }

  @Post('moves/:id/post')
  @RequirePermission('accounting.account_move.write')
  postMove(@Param('id') id: string): Promise<AccountMoveDto> {
    return this.accountingService.postMove(id);
  }

  @Post('moves/:id/reverse')
  @RequirePermission('accounting.account_move.write')
  reverseMove(@Param('id') id: string): Promise<AccountMoveDto> {
    return this.accountingService.reverseMove(id);
  }

  // Bank Statements & Reconciliation
  @Get('bank-statements')
  @RequirePermission('accounting.account_move.read')
  listBankStatements(): Promise<BankStatementDto[]> {
    return this.accountingService.listBankStatements();
  }

  @Post('bank-statements/import')
  @RequirePermission('accounting.account_move.create')
  importBankStatement(@Body() body: unknown): Promise<BankStatementDto> {
    const parsed = ImportBankStatementSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.accountingService.importBankStatement(parsed.data);
  }

  @Post('bank-statements/:id/auto-reconcile')
  @RequirePermission('accounting.account_move.write')
  autoReconcile(@Param('id') id: string): Promise<BankStatementDto> {
    return this.accountingService.autoReconcileStatement(id);
  }

  @Post('bank-statements/lines/:lineId/reconcile')
  @RequirePermission('accounting.account_move.write')
  reconcileLine(
    @Param('lineId') lineId: string,
    @Body() body: unknown,
  ): Promise<BankStatementDto> {
    const parsed = ReconcileBankLineSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.accountingService.reconcileBankLine(lineId, parsed.data);
  }

  // Financial Reports
  @Get('reports/trial-balance')
  @RequirePermission('accounting.account_move.read')
  getTrialBalance(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<TrialBalanceRowDto[]> {
    return this.accountingService.getTrialBalance(from, to);
  }

  @Get('reports/pnl')
  @RequirePermission('accounting.account_move.read')
  getPnl(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<PnlReportDto> {
    return this.accountingService.getPnl(from, to);
  }

  @Get('reports/balance-sheet')
  @RequirePermission('accounting.account_move.read')
  getBalanceSheet(
    @Query('asOf') asOf?: string,
  ): Promise<BalanceSheetReportDto> {
    return this.accountingService.getBalanceSheet(asOf);
  }

  @Get('reports/general-ledger')
  @RequirePermission('accounting.account_move.read')
  getGeneralLedger(
    @Query('accountId') accountId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.accountingService.getGeneralLedger({ accountId, from, to });
  }

  @Get('reports/aged')
  @RequirePermission('accounting.account_move.read')
  getAged(
    @Query('type') type?: 'receivable' | 'payable',
    @Query('asOf') asOf?: string,
  ): Promise<AgedPartnerRowDto[]> {
    return this.accountingService.getAgedReport(
      type === 'payable' ? 'payable' : 'receivable',
      asOf,
    );
  }
}
