import { z } from 'zod';

// ==================== INVENTORY ====================

export const StockPickingTypeSchema = z.enum(['IN', 'OUT', 'INT']);
export type StockPickingType = z.infer<typeof StockPickingTypeSchema>;

export const StockPickingStateSchema = z.enum([
  'draft',
  'ready',
  'done',
  'cancel',
]);
export type StockPickingState = z.infer<typeof StockPickingStateSchema>;

export const StockLocationUsageSchema = z.enum([
  'internal',
  'supplier',
  'customer',
  'production',
  'scrap',
]);
export type StockLocationUsage = z.infer<typeof StockLocationUsageSchema>;

export const CreateStockWarehouseSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  address: z.string().optional().nullable(),
  valuation: z.enum(['fifo', 'avco']).default('avco'),
});
export type CreateStockWarehouseInput = z.infer<
  typeof CreateStockWarehouseSchema
>;

export const CreateStockLotSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().trim().min(1),
  expiryDate: z.string().datetime().optional().nullable(),
  note: z.string().optional().nullable(),
});
export type CreateStockLotInput = z.infer<typeof CreateStockLotSchema>;

export const StockMoveLineInputSchema = z.object({
  productId: z.string().uuid(),
  description: z.string().trim().min(1),
  demandQty: z.number().positive(),
  doneQty: z.number().nonnegative().optional(),
  lotName: z.string().trim().optional().nullable(),
  lotExpiryDate: z.string().datetime().optional().nullable(),
  unitCost: z.number().nonnegative().default(0),
});
export type StockMoveLineInput = z.infer<typeof StockMoveLineInputSchema>;

export const CreateStockPickingSchema = z.object({
  pickingType: StockPickingTypeSchema.default('IN'),
  partnerId: z.string().uuid().optional().nullable(),
  locationId: z.string().uuid().optional(),
  locationDestId: z.string().uuid().optional(),
  scheduledDate: z.string().datetime().optional(),
  origin: z.string().optional().nullable(),
  sourceModel: z.string().optional().nullable(),
  sourceId: z.string().uuid().optional().nullable(),
  note: z.string().optional().nullable(),
  moves: z.array(StockMoveLineInputSchema).min(1),
});
export type CreateStockPickingInput = z.infer<typeof CreateStockPickingSchema>;

export const ValidateStockPickingSchema = z.object({
  moveUpdates: z
    .array(
      z.object({
        moveId: z.string().uuid(),
        doneQty: z.number().nonnegative(),
        lotName: z.string().trim().optional().nullable(),
        lotExpiryDate: z.string().datetime().optional().nullable(),
      }),
    )
    .optional(),
});
export type ValidateStockPickingInput = z.infer<
  typeof ValidateStockPickingSchema
>;

export const InventoryAdjustmentSchema = z.object({
  productId: z.string().uuid(),
  locationId: z.string().uuid(),
  countedQty: z.number().nonnegative(),
  lotName: z.string().trim().optional().nullable(),
  note: z.string().optional().nullable(),
});
export type InventoryAdjustmentInput = z.infer<
  typeof InventoryAdjustmentSchema
>;

export const CreateReorderingRuleSchema = z.object({
  productId: z.string().uuid(),
  locationId: z.string().uuid(),
  minQty: z.number().nonnegative(),
  maxQty: z.number().positive(),
  qtyMultiple: z.number().positive().default(1),
});
export type CreateReorderingRuleInput = z.infer<
  typeof CreateReorderingRuleSchema
>;

export interface StockWarehouseDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  address?: string | null;
  valuation: 'fifo' | 'avco';
}

export interface StockLocationDto {
  id: string;
  companyId: string;
  warehouseId?: string | null;
  code: string;
  name: string;
  usage: StockLocationUsage;
}

export interface StockLotDto {
  id: string;
  companyId: string;
  productId: string;
  productName?: string;
  name: string;
  expiryDate?: string | null;
  note?: string | null;
}

export interface StockMoveDto {
  id: string;
  productId: string;
  productName?: string;
  description: string;
  locationId: string;
  locationName?: string;
  locationDestId: string;
  locationDestName?: string;
  lotId?: string | null;
  lotName?: string | null;
  demandQty: number;
  doneQty: number;
  unitCost: number;
  state: string;
}

export interface StockPickingDto {
  id: string;
  companyId: string;
  code: string;
  pickingType: StockPickingType;
  state: StockPickingState;
  partnerId?: string | null;
  locationId: string;
  locationName?: string;
  locationDestId: string;
  locationDestName?: string;
  scheduledDate: string;
  doneDate?: string | null;
  origin?: string | null;
  sourceModel?: string | null;
  sourceId?: string | null;
  note?: string | null;
  pendingQualityChecks: number;
  moves: StockMoveDto[];
  createdAt: string;
}

export interface StockQuantDto {
  id: string;
  companyId: string;
  productId: string;
  productName?: string;
  productSku?: string | null;
  locationId: string;
  locationCode?: string;
  locationName?: string;
  locationUsage?: string;
  lotId?: string | null;
  lotName?: string | null;
  lotExpiryDate?: string | null;
  quantity: number;
  reservedQty: number;
  availableQty: number;
  unitCost: number;
  totalValue: number;
}

export interface ReorderingRuleDto {
  id: string;
  productId: string;
  productName?: string;
  locationId: string;
  locationName?: string;
  minQty: number;
  maxQty: number;
  qtyMultiple: number;
  currentQty: number;
  needsReorder: boolean;
  suggestedOrderQty: number;
}

// ==================== PURCHASE ====================

export const PurchaseOrderStateSchema = z.enum([
  'rfq',
  'sent',
  'purchase',
  'done',
  'cancel',
]);
export type PurchaseOrderState = z.infer<typeof PurchaseOrderStateSchema>;

export const PurchaseOrderLineInputSchema = z.object({
  productId: z.string().uuid(),
  description: z.string().trim().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
  taxRate: z.number().min(0).max(100).default(10),
});
export type PurchaseOrderLineInput = z.infer<
  typeof PurchaseOrderLineInputSchema
>;

export const CreatePurchaseOrderSchema = z.object({
  partnerId: z.string().uuid(),
  requisitionId: z.string().uuid().optional().nullable(),
  expectedDate: z.string().datetime().optional().nullable(),
  note: z.string().optional().nullable(),
  lines: z.array(PurchaseOrderLineInputSchema).min(1),
});
export type CreatePurchaseOrderInput = z.infer<
  typeof CreatePurchaseOrderSchema
>;

export const CreateVendorPricelistSchema = z.object({
  partnerId: z.string().uuid(),
  productId: z.string().uuid(),
  minQty: z.number().positive().default(1),
  price: z.number().nonnegative(),
  leadTimeDays: z.number().int().min(0).default(3),
  currency: z.string().default('VND'),
});
export type CreateVendorPricelistInput = z.infer<
  typeof CreateVendorPricelistSchema
>;

export const CreatePurchaseRequisitionSchema = z.object({
  name: z.string().trim().min(1),
  requisitionType: z.enum(['blanket', 'tender']).default('blanket'),
  partnerId: z.string().uuid().optional().nullable(),
  dateEnd: z.string().datetime().optional().nullable(),
  note: z.string().optional().nullable(),
  lines: z
    .array(
      z.object({
        productId: z.string().uuid(),
        productName: z.string(),
        quantity: z.number().positive(),
        targetPrice: z.number().nonnegative(),
      }),
    )
    .default([]),
});
export type CreatePurchaseRequisitionInput = z.infer<
  typeof CreatePurchaseRequisitionSchema
>;

export interface PurchaseOrderLineDto {
  id: string;
  productId: string;
  description: string;
  quantity: number;
  receivedQty: number;
  billedQty: number;
  unitPrice: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
}

export interface PurchaseOrderDto {
  id: string;
  companyId: string;
  code: string;
  partnerId: string;
  requisitionId?: string | null;
  state: PurchaseOrderState;
  orderDate: string;
  expectedDate?: string | null;
  amountUntaxed: number;
  amountTax: number;
  amountTotal: number;
  note?: string | null;
  pickingCount: number;
  billCount: number;
  lines: PurchaseOrderLineDto[];
  createdAt: string;
}

export interface ThreeWayMatchLineDto {
  lineId: string;
  productId: string;
  description: string;
  orderedQty: number;
  receivedQty: number;
  billedQty: number;
  status: 'matched' | 'waiting_receipt' | 'waiting_bill' | 'over_billed';
}

export interface ThreeWayMatchDto {
  orderId: string;
  orderCode: string;
  overallStatus: 'matched' | 'partial' | 'discrepancy';
  lines: ThreeWayMatchLineDto[];
}

export interface VendorPricelistDto {
  id: string;
  partnerId: string;
  partnerName?: string;
  productId: string;
  productName?: string;
  minQty: number;
  price: number;
  leadTimeDays: number;
  currency: string;
}

export interface PurchaseRequisitionDto {
  id: string;
  code: string;
  name: string;
  requisitionType: 'blanket' | 'tender';
  state: string;
  partnerId?: string | null;
  dateEnd?: string | null;
  note?: string | null;
  lines: Array<{
    productId: string;
    productName: string;
    quantity: number;
    targetPrice: number;
  }>;
  createdAt: string;
}
