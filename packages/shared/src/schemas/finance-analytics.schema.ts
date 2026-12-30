import { z } from 'zod';

// ==================== SPREADSHEET ====================

export const SpreadsheetSheetSchema = z.object({
  name: z.string().min(1).default('Sheet1'),
  rows: z.number().int().min(5).max(100).default(20),
  cols: z.number().int().min(3).max(26).default(10),
  cells: z.record(z.string()).default({}),
  charts: z.array(z.object({
    name: z.string().min(1),
    kind: z.enum(['bar', 'line', 'pie']),
    categories: z.array(z.string()),
    series: z.array(z.object({ name: z.string(), values: z.array(z.number()) })),
  })).optional(),
});
export type SpreadsheetSheet = z.infer<typeof SpreadsheetSheetSchema>;

export const CreateSpreadsheetSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional().nullable(),
  isTemplate: z.boolean().default(false),
  isDashboardPinned: z.boolean().default(false),
  sheets: z.array(SpreadsheetSheetSchema).min(1),
});
export type CreateSpreadsheetInput = z.infer<typeof CreateSpreadsheetSchema>;

export const UpdateSpreadsheetSchema = CreateSpreadsheetSchema.partial();
export type UpdateSpreadsheetInput = z.infer<typeof UpdateSpreadsheetSchema>;

export interface SpreadsheetWorkbookDto {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  isTemplate: boolean;
  isDashboardPinned: boolean;
  sheets: SpreadsheetSheet[];
  evaluatedSheets?: Array<{
    name: string;
    values: Record<string, string | number | boolean | null>;
  }>;
  createdAt: string;
  updatedAt: string;
}

// ==================== EQUITY ====================

export const CreateShareClassSchema = z.object({
  name: z.string().trim().min(1),
  code: z.string().trim().min(1),
  votingRights: z.number().nonnegative().default(1),
  liquidationPreference: z.number().nonnegative().default(1),
  pricePerShare: z.number().positive().default(10000),
});
export type CreateShareClassInput = z.infer<typeof CreateShareClassSchema>;

export const CreateShareholderSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email().optional().nullable(),
  partnerId: z.string().uuid().optional().nullable(),
  shareholderType: z
    .enum(['founder', 'investor', 'employee', 'advisor'])
    .default('founder'),
});
export type CreateShareholderInput = z.infer<typeof CreateShareholderSchema>;

export const CreateEquityTransactionSchema = z.object({
  transactionType: z
    .enum(['issuance', 'transfer', 'split', 'cancellation'])
    .default('issuance'),
  shareClassId: z.string().uuid(),
  shareholderId: z.string().uuid(),
  targetShareholderId: z.string().uuid().optional().nullable(),
  shares: z.number().positive(),
  pricePerShare: z.number().nonnegative().default(10000),
  transactionDate: z.string().datetime().optional(),
  roundName: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
});
export type CreateEquityTransactionInput = z.infer<
  typeof CreateEquityTransactionSchema
>;

export const CreateOptionGrantSchema = z.object({
  shareholderId: z.string().uuid(),
  shareClassId: z.string().uuid(),
  totalOptions: z.number().positive(),
  strikePrice: z.number().nonnegative().default(10000),
  grantDate: z.string().datetime().optional(),
  vestingMonths: z.number().int().min(1).default(48),
  cliffMonths: z.number().int().min(0).default(12),
});
export type CreateOptionGrantInput = z.infer<typeof CreateOptionGrantSchema>;

export interface ShareClassDto {
  id: string;
  companyId: string;
  name: string;
  code: string;
  votingRights: number;
  liquidationPreference: number;
  pricePerShare: number;
}

export interface ShareholderDto {
  id: string;
  companyId: string;
  name: string;
  email?: string | null;
  partnerId?: string | null;
  shareholderType: 'founder' | 'investor' | 'employee' | 'advisor';
}

export interface EquityTransactionDto {
  id: string;
  companyId: string;
  code: string;
  transactionType: 'issuance' | 'transfer' | 'split' | 'cancellation';
  shareClassId: string;
  shareClassName?: string;
  shareholderId: string;
  shareholderName?: string;
  targetShareholderId?: string | null;
  targetShareholderName?: string | null;
  shares: number;
  pricePerShare: number;
  totalAmount: number;
  transactionDate: string;
  roundName?: string | null;
  note?: string | null;
}

export interface OptionGrantDto {
  id: string;
  companyId: string;
  code: string;
  shareholderId: string;
  shareholderName?: string;
  shareClassId: string;
  shareClassName?: string;
  totalOptions: number;
  vestedOptions: number;
  strikePrice: number;
  grantDate: string;
  vestingMonths: number;
  cliffMonths: number;
  exercisedOptions: number;
  state: 'active' | 'exercised' | 'cancelled';
}

export interface CapTableRowDto {
  shareholderId: string;
  shareholderName: string;
  shareholderType: string;
  commonShares: number;
  preferredShares: number;
  totalShares: number;
  optionPoolShares: number;
  fullyDilutedShares: number;
  basicOwnershipPct: number;
  fullyDilutedPct: number;
  estimatedValue: number;
}

export interface CapTableDto {
  totalBasicShares: number;
  totalOptionShares: number;
  totalFullyDilutedShares: number;
  latestPricePerShare: number;
  impliedValuation: number;
  rows: CapTableRowDto[];
}

// ==================== ESG ====================

export const EsgScopeSchema = z.enum(['scope_1', 'scope_2', 'scope_3']);
export type EsgScope = z.infer<typeof EsgScopeSchema>;

export const CreateEsgEmissionSchema = z.object({
  date: z.string().datetime().optional(),
  period: z.string().trim().min(4),
  scope: EsgScopeSchema,
  category: z.string().trim().min(1),
  activityLabel: z.string().trim().min(1),
  quantity: z.number().positive(),
  unit: z.string().trim().min(1).default('kWh'),
  emissionFactor: z.number().nonnegative().optional(),
  sourceMoveId: z.string().uuid().optional().nullable(),
  note: z.string().optional().nullable(),
});
export type CreateEsgEmissionInput = z.infer<typeof CreateEsgEmissionSchema>;

export const CreateEsgMetricSchema = z.object({
  period: z.string().trim().min(4),
  pillar: z.enum(['environmental', 'social', 'governance']),
  name: z.string().trim().min(1),
  value: z.number(),
  unit: z.string().trim().min(1),
  targetValue: z.number().optional().nullable(),
  note: z.string().optional().nullable(),
});
export type CreateEsgMetricInput = z.infer<typeof CreateEsgMetricSchema>;

export interface EsgEmissionEntryDto {
  id: string;
  companyId: string;
  date: string;
  period: string;
  scope: EsgScope;
  category: string;
  activityLabel: string;
  quantity: number;
  unit: string;
  emissionFactor: number;
  co2eKg: number;
  sourceMoveId?: string | null;
  note?: string | null;
}

export interface EsgMetricDto {
  id: string;
  companyId: string;
  period: string;
  pillar: 'environmental' | 'social' | 'governance';
  name: string;
  value: number;
  unit: string;
  targetValue?: number | null;
  note?: string | null;
}

export interface EsgDashboardDto {
  totalCo2eKg: number;
  totalCo2eTonnes: number;
  byScope: {
    scope_1: number;
    scope_2: number;
    scope_3: number;
  };
  byPeriod: Array<{
    period: string;
    scope_1: number;
    scope_2: number;
    scope_3: number;
    total: number;
  }>;
  metrics: EsgMetricDto[];
}
