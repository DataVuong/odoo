import { z } from 'zod';

export const AccountTypeSchema = z.enum([
  'asset',
  'liability',
  'equity',
  'income',
  'expense',
]);
export type AccountType = z.infer<typeof AccountTypeSchema>;

export const JournalTypeSchema = z.enum([
  'sale',
  'purchase',
  'bank',
  'cash',
  'general',
]);
export type JournalType = z.infer<typeof JournalTypeSchema>;

export const AccountMoveTypeSchema = z.enum([
  'out_invoice',
  'in_invoice',
  'out_refund',
  'in_refund',
  'entry',
]);
export type AccountMoveType = z.infer<typeof AccountMoveTypeSchema>;

export const AccountMoveStateSchema = z.enum(['draft', 'posted', 'cancel']);
export type AccountMoveState = z.infer<typeof AccountMoveStateSchema>;

export const PaymentStateSchema = z.enum([
  'not_paid',
  'partial',
  'paid',
  'in_payment',
]);
export type PaymentState = z.infer<typeof PaymentStateSchema>;

export const CreateAccountSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  accountType: AccountTypeSchema,
  reconcile: z.boolean().default(false),
});
export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;

export const CreateJournalSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  journalType: JournalTypeSchema,
  defaultAccountId: z.string().uuid().optional().nullable(),
});
export type CreateJournalInput = z.infer<typeof CreateJournalSchema>;

export const InvoiceLineInputSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  accountId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1),
  quantity: z.number().positive().default(1),
  unitPrice: z.number().nonnegative().default(0),
  taxRate: z.number().min(0).max(100).default(10),
});
export type InvoiceLineInput = z.infer<typeof InvoiceLineInputSchema>;

export const CreateInvoiceSchema = z.object({
  moveType: z
    .enum(['out_invoice', 'in_invoice', 'out_refund', 'in_refund'])
    .default('out_invoice'),
  partnerId: z.string().uuid(),
  journalId: z.string().uuid().optional(),
  invoiceDate: z.string().datetime().optional(),
  dueDate: z.string().datetime().optional().nullable(),
  ref: z.string().optional().nullable(),
  sourceModel: z.string().optional().nullable(),
  sourceId: z.string().uuid().optional().nullable(),
  note: z.string().optional().nullable(),
  lines: z.array(InvoiceLineInputSchema).min(1),
  customFields: z.record(z.unknown()).default({}),
});
export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;

export const JournalEntryLineInputSchema = z.object({
  accountId: z.string().uuid(),
  partnerId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1),
  debit: z.number().nonnegative().default(0),
  credit: z.number().nonnegative().default(0),
});
export type JournalEntryLineInput = z.infer<typeof JournalEntryLineInputSchema>;

export const CreateJournalEntrySchema = z.object({
  journalId: z.string().uuid(),
  invoiceDate: z.string().datetime().optional(),
  ref: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
  lines: z.array(JournalEntryLineInputSchema).min(2),
  customFields: z.record(z.unknown()).default({}),
});
export type CreateJournalEntryInput = z.infer<typeof CreateJournalEntrySchema>;

export const RegisterPaymentSchema = z.object({
  journalId: z.string().uuid().optional(),
  amount: z.number().positive(),
  paymentDate: z.string().datetime().optional(),
  ref: z.string().optional().nullable(),
});
export type RegisterPaymentInput = z.infer<typeof RegisterPaymentSchema>;

export const ImportBankStatementSchema = z.object({
  name: z.string().trim().min(1),
  journalId: z.string().uuid(),
  date: z.string().datetime().optional(),
  balanceStart: z.number().default(0),
  csvContent: z.string().min(1),
});
export type ImportBankStatementInput = z.infer<
  typeof ImportBankStatementSchema
>;

export const ReconcileBankLineSchema = z.object({
  matchedPaymentId: z.string().uuid().optional().nullable(),
  matchedMoveId: z.string().uuid().optional().nullable(),
});
export type ReconcileBankLineInput = z.infer<typeof ReconcileBankLineSchema>;

export interface AccountAccountDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  accountType: AccountType;
  reconcile: boolean;
}

export interface AccountJournalDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  journalType: JournalType;
  defaultAccountId?: string | null;
}

export interface AccountMoveLineDto {
  id: string;
  moveId: string;
  accountId: string;
  accountCode?: string;
  accountName?: string;
  partnerId?: string | null;
  productId?: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  debit: number;
  credit: number;
  reconciled: boolean;
}

export interface AccountPaymentDto {
  id: string;
  companyId: string;
  code: string;
  moveId?: string | null;
  journalId: string;
  partnerId?: string | null;
  paymentType: 'inbound' | 'outbound';
  amount: number;
  paymentDate: string;
  ref?: string | null;
  state: 'draft' | 'posted' | 'cancelled';
  paymentMoveId?: string | null;
}

export interface AccountMoveDto {
  id: string;
  companyId: string;
  code: string;
  moveType: AccountMoveType;
  state: AccountMoveState;
  paymentState: PaymentState;
  journalId: string;
  journalName?: string;
  partnerId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  isOverdue: boolean;
  ref?: string | null;
  sourceModel?: string | null;
  sourceId?: string | null;
  reversalOfId?: string | null;
  amountUntaxed: number;
  amountTax: number;
  amountTotal: number;
  amountResidual: number;
  note?: string | null;
  lines: AccountMoveLineDto[];
  payments: AccountPaymentDto[];
  createdAt: string;
  updatedAt: string;
}

export interface BankStatementLineDto {
  id: string;
  statementId: string;
  date: string;
  label: string;
  partnerName?: string | null;
  amount: number;
  ref?: string | null;
  isReconciled: boolean;
  matchedPaymentId?: string | null;
  matchedMoveId?: string | null;
}

export interface BankStatementDto {
  id: string;
  companyId: string;
  name: string;
  journalId: string;
  date: string;
  balanceStart: number;
  balanceEnd: number;
  state: 'open' | 'posted';
  lines: BankStatementLineDto[];
}

export interface TrialBalanceRowDto {
  accountId: string;
  code: string;
  name: string;
  accountType: AccountType;
  debit: number;
  credit: number;
  balance: number;
}

export interface PnlReportDto {
  from: string | null;
  to: string | null;
  incomeRows: TrialBalanceRowDto[];
  expenseRows: TrialBalanceRowDto[];
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}

export interface BalanceSheetReportDto {
  asOf: string | null;
  assets: TrialBalanceRowDto[];
  liabilities: TrialBalanceRowDto[];
  equity: TrialBalanceRowDto[];
  currentEarnings: number;
  totalAssets: number;
  totalLiabilitiesAndEquity: number;
}

export interface AgedPartnerRowDto {
  partnerId: string;
  partnerName: string;
  current: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  over90: number;
  total: number;
}
