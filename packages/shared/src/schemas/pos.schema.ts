import { z } from 'zod';

export const PosModeSchema = z.enum(['shop', 'restaurant']);
export type PosMode = z.infer<typeof PosModeSchema>;

export const PosSessionStateSchema = z.enum(['opening', 'open', 'closed']);
export type PosSessionState = z.infer<typeof PosSessionStateSchema>;

export const PosPaymentMethodTypeSchema = z.enum(['cash', 'bank_qr', 'card']);
export type PosPaymentMethodType = z.infer<typeof PosPaymentMethodTypeSchema>;

export const CreatePosConfigSchema = z.object({
  name: z.string().min(1),
  mode: PosModeSchema.default('shop'),
});
export type CreatePosConfigInput = z.infer<typeof CreatePosConfigSchema>;

export const OpenPosSessionSchema = z.object({
  configId: z.string().uuid(),
  openingCash: z.number().nonnegative().default(0),
  openingNote: z.string().optional().nullable(),
});
export type OpenPosSessionInput = z.infer<typeof OpenPosSessionSchema>;

export const ClosePosSessionSchema = z.object({
  closingCash: z.number().nonnegative(),
  closingNote: z.string().optional().nullable(),
});
export type ClosePosSessionInput = z.infer<typeof ClosePosSessionSchema>;

export const PosOrderLineInputSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRate: z.number().min(0).max(100).default(10),
  note: z.string().optional().nullable(),
});
export type PosOrderLineInput = z.infer<typeof PosOrderLineInputSchema>;

export const PosPaymentInputSchema = z.object({
  paymentMethodId: z.string().uuid(),
  amount: z.number().positive(),
});
export type PosPaymentInput = z.infer<typeof PosPaymentInputSchema>;

export const CreatePosOrderSchema = z.object({
  sessionId: z.string().uuid(),
  partnerId: z.string().uuid().optional().nullable(),
  tableId: z.string().uuid().optional().nullable(),
  clientOrderRef: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
  lines: z.array(PosOrderLineInputSchema).min(1),
  payments: z.array(PosPaymentInputSchema).min(1),
  sendToKitchen: z.boolean().default(false),
});
export type CreatePosOrderInput = z.infer<typeof CreatePosOrderSchema>;

export const TransferPosTableSchema = z.object({
  fromTableId: z.string().uuid(),
  toTableId: z.string().uuid(),
});
export type TransferPosTableInput = z.infer<typeof TransferPosTableSchema>;

export interface PosConfigDto {
  id: string;
  companyId: string;
  name: string;
  mode: PosMode;
}

export interface PosPaymentMethodDto {
  id: string;
  companyId: string;
  name: string;
  type: PosPaymentMethodType;
  isCash: boolean;
}

export interface PosTableDto {
  id: string;
  floorId: string;
  name: string;
  seats: number;
  status: 'available' | 'occupied';
  posX: number;
  posY: number;
}

export interface PosFloorDto {
  id: string;
  configId: string;
  name: string;
  sequence: number;
  tables: PosTableDto[];
}

export interface PosSessionDto {
  id: string;
  companyId: string;
  configId: string;
  code: string;
  userId: string;
  state: PosSessionState;
  openingCash: number;
  expectedCash: number;
  closingCash?: number | null;
  cashDifference?: number | null;
  openedAt: string;
  closedAt?: string | null;
  totalSales: number;
  orderCount: number;
}

export interface PosOrderDto {
  id: string;
  companyId: string;
  sessionId: string;
  code: string;
  clientOrderRef?: string | null;
  partnerId?: string | null;
  tableId?: string | null;
  state: 'paid' | 'cancelled';
  amountUntaxed: number;
  amountTax: number;
  amountTotal: number;
  amountPaid: number;
  amountReturn: number;
  kitchenStatus?: 'none' | 'pending' | 'preparing' | 'ready' | 'served';
  createdAt: string;
}
