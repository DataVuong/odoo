import { z } from 'zod';

const COMPANY_NAME_REGEX = /^[\p{L}\p{N}\s]+$/u;

export const SUPPORTED_CURRENCY_CODES = ['VND', 'USD'] as const;
export type SupportedCurrencyCode = (typeof SUPPORTED_CURRENCY_CODES)[number];

export const SupportedCurrencySchema = z.enum(SUPPORTED_CURRENCY_CODES, {
  errorMap: () => ({ message: 'Chỉ hỗ trợ 2 loại tiền tệ: VND và USD' }),
});

export const SUPPORTED_CURRENCIES: Record<
  SupportedCurrencyCode,
  { code: SupportedCurrencyCode; name: string; symbol: string; defaultRate: number }
> = {
  VND: { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', defaultRate: 1 },
  USD: { code: 'USD', name: 'US Dollar', symbol: '$', defaultRate: 25400 },
};

export const UpdateCompanySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên công ty không được để trống')
    .regex(COMPANY_NAME_REGEX, 'Tên công ty không được chứa ký tự đặc biệt')
    .optional(),
  currency: SupportedCurrencySchema.optional(),
  logoUrl: z.string().url().optional().nullable(),
});

export type UpdateCompanyInput = z.infer<typeof UpdateCompanySchema>;

export const CreateTaxSchema = z.object({
  name: z.string().trim().min(1, 'Tên thuế không được để trống'),
  rate: z.number().min(0, 'Thuế suất từ 0–100%').max(100, 'Thuế suất từ 0–100%'),
  type: z.enum(['sale', 'purchase']).default('sale'),
});

export type CreateTaxInput = z.infer<typeof CreateTaxSchema>;

export const SetTaxArchivedSchema = z.object({ isArchived: z.boolean() });
export type SetTaxArchivedInput = z.infer<typeof SetTaxArchivedSchema>;

export const CreateCurrencySchema = z.object({
  code: SupportedCurrencySchema,
  name: z.string().trim().min(1, 'Tên tiền tệ không được để trống'),
  symbol: z.string().trim().min(1, 'Ký hiệu không được để trống'),
  rateToBase: z.number().positive('Tỷ giá phải lớn hơn 0'),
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
  isArchived: boolean;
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

export const CreateRoleSchema = z.object({
  name: z.string().trim().min(1, 'Tên vai trò không được để trống'),
  permissionCodes: z.array(z.string().min(1)).default([]),
});
export type CreateRoleInput = z.infer<typeof CreateRoleSchema>;

export const UpdateRoleSchema = z.object({
  name: z.string().trim().min(1, 'Tên vai trò không được để trống').optional(),
  permissionCodes: z.array(z.string().min(1)).optional(),
});
export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>;

export const SetUserRolesSchema = z.object({
  roleIds: z.array(z.string().uuid()),
});
export type SetUserRolesInput = z.infer<typeof SetUserRolesSchema>;

export const CreateCompanyUserSchema = z.object({
  fullName: z.string().trim().min(1, 'Họ tên không được để trống'),
  email: z.string().trim().email('Email không hợp lệ').toLowerCase(),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
  roleIds: z.array(z.string().uuid()).default([]),
});
export type CreateCompanyUserInput = z.infer<typeof CreateCompanyUserSchema>;

export interface PermissionDto {
  id: string;
  code: string;
  moduleKey: string;
  modelName: string;
  action: string;
}

export interface CompanyUserDto {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  roles: Array<{ id: string; name: string }>;
}
