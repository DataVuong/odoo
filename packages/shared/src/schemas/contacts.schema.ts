import { z } from 'zod';

const NO_SPECIAL_CHARS_REGEX = /^[\p{L}\p{N}\s]+$/u;
const STREET_REGEX = /^[\p{L}\p{N}\s,./-]+$/u;
const TAX_CODE_REGEX = /^\d+(-\d+)?$/;
const PHONE_REGEX = /^\+?[0-9]{8,15}$/;

export const PartnerAddressTypeSchema = z.enum(['invoice', 'delivery', 'other']);
export type PartnerAddressType = z.infer<typeof PartnerAddressTypeSchema>;

export const CreatePartnerAddressSchema = z.object({
  type: PartnerAddressTypeSchema.default('other'),
  label: z
    .string()
    .trim()
    .min(1, 'Nhãn địa chỉ không được để trống')
    .regex(NO_SPECIAL_CHARS_REGEX, 'Nhãn địa chỉ không được chứa ký tự đặc biệt'),
  street: z
    .string()
    .trim()
    .min(1, 'Địa chỉ không được để trống')
    .regex(STREET_REGEX, 'Địa chỉ không được chứa ký tự đặc biệt'),
  city: z
    .string()
    .trim()
    .regex(NO_SPECIAL_CHARS_REGEX, 'Thành phố không được chứa ký tự đặc biệt')
    .optional(),
  phone: z
    .string()
    .trim()
    .regex(PHONE_REGEX, 'Số điện thoại chỉ được nhập số (8–15 chữ số)')
    .optional(),
});

export type CreatePartnerAddressInput = z.infer<typeof CreatePartnerAddressSchema>;

export const CreatePartnerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên đối tác không được để trống')
    .regex(NO_SPECIAL_CHARS_REGEX, 'Tên đối tác không được chứa ký tự đặc biệt'),
  isCompany: z.boolean().default(true),
  parentId: z.string().uuid().optional().nullable(),
  isCustomer: z.boolean().default(true),
  isVendor: z.boolean().default(false),
  isEmployee: z.boolean().default(false),
  taxCode: z
    .string()
    .trim()
    .regex(
      TAX_CODE_REGEX,
      'Mã số thuế chỉ được nhập số (không chứa chữ hoặc ký tự đặc biệt)',
    )
    .optional()
    .nullable(),
  email: z
    .string()
    .trim()
    .email('Email không đúng định dạng')
    .optional()
    .nullable(),
  phone: z
    .string()
    .trim()
    .regex(
      PHONE_REGEX,
      'Số điện thoại chỉ được nhập số (8–15 chữ số, không chứa chữ)',
    )
    .optional()
    .nullable(),
  street: z
    .string()
    .trim()
    .regex(STREET_REGEX, 'Địa chỉ không được chứa ký tự đặc biệt')
    .optional()
    .nullable(),
  city: z
    .string()
    .trim()
    .regex(NO_SPECIAL_CHARS_REGEX, 'Thành phố không được chứa ký tự đặc biệt')
    .optional()
    .nullable(),
  country: z.string().default('VN'),
  tags: z.array(z.string()).default([]),
  addresses: z.array(CreatePartnerAddressSchema).default([]),
  customFields: z.record(z.unknown()).default({}),
});

export type CreatePartnerInput = z.infer<typeof CreatePartnerSchema>;
export const UpdatePartnerSchema = CreatePartnerSchema.partial();
export type UpdatePartnerInput = z.infer<typeof UpdatePartnerSchema>;

export interface PartnerAddressDto {
  id: string;
  type: PartnerAddressType;
  label: string;
  street: string;
  city?: string | null;
  phone?: string | null;
}

export interface PartnerDto {
  id: string;
  companyId: string;
  parentId?: string | null;
  name: string;
  isCompany: boolean;
  isCustomer: boolean;
  isVendor: boolean;
  isEmployee: boolean;
  taxCode?: string | null;
  email?: string | null;
  phone?: string | null;
  street?: string | null;
  city?: string | null;
  country: string;
  tags: string[];
  addresses: PartnerAddressDto[];
  customFields: Record<string, unknown>;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}
