import { z } from 'zod';

export const SaleOrderStateSchema = z.enum([
  'draft',
  'sent',
  'sale',
  'done',
  'cancel',
]);
export type SaleOrderState = z.infer<typeof SaleOrderStateSchema>;

export const CreatePaymentTermSchema = z.object({
  name: z.string().min(1),
  days: z.number().int().min(0).default(0),
  note: z.string().optional().nullable(),
});
export type CreatePaymentTermInput = z.infer<typeof CreatePaymentTermSchema>;

export const SaleOrderLineInputSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  description: z.string().min(1),
  quantity: z.number().positive().default(1),
  unitPrice: z.number().nonnegative().default(0),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRate: z.number().min(0).max(100).default(10),
});
export type SaleOrderLineInput = z.infer<typeof SaleOrderLineInputSchema>;

export const CreateSaleOrderSchema = z.object({
  partnerId: z.string().uuid(),
  opportunityId: z.string().uuid().optional().nullable(),
  paymentTermId: z.string().uuid().optional().nullable(),
  validityDate: z.string().datetime().optional().nullable(),
  note: z.string().optional().nullable(),
  lines: z.array(SaleOrderLineInputSchema).min(1),
  customFields: z.record(z.unknown()).default({}),
});
export type CreateSaleOrderInput = z.infer<typeof CreateSaleOrderSchema>;

export const UpdateSaleOrderSchema = CreateSaleOrderSchema.partial();
export type UpdateSaleOrderInput = z.infer<typeof UpdateSaleOrderSchema>;

export const SignSaleOrderPortalSchema = z.object({
  signedBy: z.string().min(1),
  signatureData: z.string().min(1),
});
export type SignSaleOrderPortalInput = z.infer<typeof SignSaleOrderPortalSchema>;

export interface PaymentTermDto {
  id: string;
  companyId: string;
  name: string;
  days: number;
  note?: string | null;
}

export interface SaleOrderLineDto {
  id: string;
  productId?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
}

export interface SaleOrderDto {
  id: string;
  companyId: string;
  code: string;
  partnerId: string;
  partnerName?: string | null;
  opportunityId?: string | null;
  paymentTermId?: string | null;
  state: SaleOrderState;
  orderDate: string;
  validityDate?: string | null;
  amountUntaxed: number;
  amountTax: number;
  amountTotal: number;
  portalToken: string;
  signedBy?: string | null;
  signedAt?: string | null;
  note?: string | null;
  lines: SaleOrderLineDto[];
  customFields: Record<string, unknown>;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}
