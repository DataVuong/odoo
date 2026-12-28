import { z } from 'zod';

export const RentalPricingUnitSchema = z.enum(['hour', 'day', 'week']);
export type RentalPricingUnit = z.infer<typeof RentalPricingUnitSchema>;

export const RentalOrderStateSchema = z.enum([
  'draft',
  'confirmed',
  'picked_up',
  'returned',
  'cancelled',
]);
export type RentalOrderState = z.infer<typeof RentalOrderStateSchema>;

export const RentalOrderLineInputSchema = z.object({
  productId: z.string().uuid(),
  description: z.string().min(1),
  quantity: z.number().int().positive().default(1),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  pricingUnit: RentalPricingUnitSchema.default('day'),
  unitPrice: z.number().nonnegative(),
  lateFeePerDay: z.number().nonnegative().default(0),
});
export type RentalOrderLineInput = z.infer<typeof RentalOrderLineInputSchema>;

export const CreateRentalOrderSchema = z.object({
  partnerId: z.string().uuid(),
  depositAmount: z.number().nonnegative().default(0),
  note: z.string().optional().nullable(),
  lines: z.array(RentalOrderLineInputSchema).min(1),
  customFields: z.record(z.unknown()).default({}),
});
export type CreateRentalOrderInput = z.infer<typeof CreateRentalOrderSchema>;

export const ReturnRentalOrderSchema = z.object({
  actualReturnDate: z.string().datetime().optional(),
  returnCondition: z.string().default('Good'),
});
export type ReturnRentalOrderInput = z.infer<typeof ReturnRentalOrderSchema>;

export interface RentalOrderLineDto {
  id: string;
  productId: string;
  description: string;
  quantity: number;
  startDate: string;
  endDate: string;
  pricingUnit: RentalPricingUnit;
  unitPrice: number;
  lateFeePerDay: number;
  subtotal: number;
  lateFeeAmount: number;
  returnCondition?: string | null;
  actualReturnDate?: string | null;
}

export interface RentalOrderDto {
  id: string;
  companyId: string;
  code: string;
  partnerId: string;
  state: RentalOrderState;
  depositAmount: number;
  amountTotal: number;
  lateFeeAmount: number;
  pickedUpAt?: string | null;
  returnedAt?: string | null;
  note?: string | null;
  lines: RentalOrderLineDto[];
  createdAt: string;
  updatedAt: string;
}
