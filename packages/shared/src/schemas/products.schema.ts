import { z } from 'zod';

export const ProductTypeSchema = z.enum(['storable', 'consumable', 'service']);
export type ProductType = z.infer<typeof ProductTypeSchema>;

export const CreateProductVariantSchema = z.object({
  sku: z.string().optional().nullable(),
  barcode: z.string().optional().nullable(),
  attributes: z.record(z.string()).default({}),
  priceExtra: z.number().default(0),
});

export type CreateProductVariantInput = z.infer<typeof CreateProductVariantSchema>;

export const CreateProductTemplateSchema = z.object({
  name: z.string().min(1),
  productType: ProductTypeSchema.default('storable'),
  categoryId: z.string().uuid().optional().nullable(),
  uomId: z.string().uuid(),
  listPrice: z.number().nonnegative().default(0),
  standardCost: z.number().nonnegative().default(0),
  defaultTaxIds: z.array(z.string().uuid()).default([]),
  sku: z.string().optional().nullable(),
  barcode: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  variants: z.array(CreateProductVariantSchema).default([]),
  customFields: z.record(z.unknown()).default({}),
});

export type CreateProductTemplateInput = z.infer<typeof CreateProductTemplateSchema>;
export const UpdateProductTemplateSchema = CreateProductTemplateSchema.partial();
export type UpdateProductTemplateInput = z.infer<typeof UpdateProductTemplateSchema>;

export interface ProductCategoryDto {
  id: string;
  companyId: string;
  name: string;
  parentId?: string | null;
}

export interface UomDto {
  id: string;
  companyId: string;
  name: string;
  category: string;
  ratio: number;
  uomType: 'reference' | 'bigger' | 'smaller';
}

export interface ProductVariantDto {
  id: string;
  templateId: string;
  sku?: string | null;
  barcode?: string | null;
  attributes: Record<string, string>;
  priceExtra: number;
}

export interface ProductTemplateDto {
  id: string;
  companyId: string;
  name: string;
  productType: ProductType;
  categoryId?: string | null;
  uomId: string;
  listPrice: number;
  standardCost: number;
  defaultTaxIds: string[];
  sku?: string | null;
  barcode?: string | null;
  description?: string | null;
  variants: ProductVariantDto[];
  customFields: Record<string, unknown>;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PricelistDto {
  id: string;
  companyId: string;
  name: string;
  currency: string;
}
