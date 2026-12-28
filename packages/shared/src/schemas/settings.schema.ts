import { z } from 'zod';

export const UpdateCompanySchema = z.object({
  name: z.string().min(1).optional(),
  currency: z.string().min(3).max(10).optional(),
  logoUrl: z.string().url().optional().nullable(),
});

export type UpdateCompanyInput = z.infer<typeof UpdateCompanySchema>;

export const CreateTaxSchema = z.object({
  name: z.string().min(1),
  rate: z.number().min(0).max(100),
  type: z.enum(['sale', 'purchase']).default('sale'),
});

export type CreateTaxInput = z.infer<typeof CreateTaxSchema>;

export const CreateCurrencySchema = z.object({
  code: z.string().min(3).max(10),
  name: z.string().min(1),
  symbol: z.string().min(1),
  rateToBase: z.number().positive(),
});

export type CreateCurrencyInput = z.infer<typeof CreateCurrencySchema>;

export const CreateSequenceSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  prefix: z.string().min(1),
  padding: z.number().int().min(1).max(10).default(4),
  step: z.number().int().min(1).default(1),
});

export type CreateSequenceInput = z.infer<typeof CreateSequenceSchema>;

export interface TaxDto {
  id: string;
  companyId: string;
  name: string;
  rate: number;
  type: 'sale' | 'purchase';
}

export interface CurrencyDto {
  id: string;
  code: string;
  name: string;
  symbol: string;
  rateToBase: number;
  isActive: boolean;
}

export interface SequenceDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  prefix: string;
  padding: number;
  nextNumber: number;
  step: number;
}
