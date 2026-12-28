import { z } from 'zod';

export const BillingIntervalSchema = z.enum(['monthly', 'quarterly', 'yearly']);
export type BillingInterval = z.infer<typeof BillingIntervalSchema>;

export const SubscriptionStateSchema = z.enum([
  'draft',
  'active',
  'paused',
  'cancelled',
  'expired',
]);
export type SubscriptionState = z.infer<typeof SubscriptionStateSchema>;

export const CreateSubscriptionPlanSchema = z.object({
  name: z.string().min(1),
  billingInterval: BillingIntervalSchema.default('monthly'),
  autoRenew: z.boolean().default(true),
  trialDays: z.number().int().min(0).default(0),
  price: z.number().nonnegative(),
  description: z.string().optional().nullable(),
});
export type CreateSubscriptionPlanInput = z.infer<
  typeof CreateSubscriptionPlanSchema
>;

export const SubscriptionLineInputSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  description: z.string().min(1),
  quantity: z.number().positive().default(1),
  unitPrice: z.number().nonnegative(),
});
export type SubscriptionLineInput = z.infer<typeof SubscriptionLineInputSchema>;

export const CreateSubscriptionSchema = z.object({
  partnerId: z.string().uuid(),
  planId: z.string().uuid(),
  startDate: z.string().datetime().optional(),
  autoRenew: z.boolean().optional(),
  lines: z.array(SubscriptionLineInputSchema).min(1),
  customFields: z.record(z.unknown()).default({}),
});
export type CreateSubscriptionInput = z.infer<typeof CreateSubscriptionSchema>;

export interface SubscriptionPlanDto {
  id: string;
  companyId: string;
  name: string;
  billingInterval: BillingInterval;
  autoRenew: boolean;
  trialDays: number;
  price: number;
  description?: string | null;
}

export interface SubscriptionLineDto {
  id: string;
  productId?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface SubscriptionDto {
  id: string;
  companyId: string;
  code: string;
  partnerId: string;
  planId: string;
  planName?: string | null;
  billingInterval: BillingInterval;
  state: SubscriptionState;
  autoRenew: boolean;
  startDate: string;
  nextBillingDate: string;
  endDate?: string | null;
  recurringTotal: number;
  mrrAmount: number;
  renewalCount: number;
  lines: SubscriptionLineDto[];
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionKpiDto {
  mrr: number;
  arr: number;
  activeCount: number;
  pausedCount: number;
  cancelledCount: number;
  churnRate: number;
  renewalRate: number;
}
