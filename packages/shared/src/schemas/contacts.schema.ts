import { z } from 'zod';

export const PartnerAddressTypeSchema = z.enum(['invoice', 'delivery', 'other']);
export type PartnerAddressType = z.infer<typeof PartnerAddressTypeSchema>;

export const CreatePartnerAddressSchema = z.object({
  type: PartnerAddressTypeSchema.default('other'),
  label: z.string().min(1),
  street: z.string().min(1),
  city: z.string().optional(),
  phone: z.string().optional(),
});

export type CreatePartnerAddressInput = z.infer<typeof CreatePartnerAddressSchema>;

export const CreatePartnerSchema = z.object({
  name: z.string().min(1),
  isCompany: z.boolean().default(true),
  parentId: z.string().uuid().optional().nullable(),
  isCustomer: z.boolean().default(true),
  isVendor: z.boolean().default(false),
  isEmployee: z.boolean().default(false),
  taxCode: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  street: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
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
