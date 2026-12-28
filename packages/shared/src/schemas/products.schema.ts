import { z } from 'zod';

const PRODUCT_NAME_REGEX = /^[\p{L}\p{N}\s"'.()\-/]+$/u;
const SIMPLE_NAME_REGEX = /^[\p{L}\s&\-/]+$/u;
const SKU_REGEX = /^[A-Za-z0-9_-]+$/;
const BARCODE_REGEX = /^[A-Za-z0-9]+$/;

export const ProductTypeSchema = z.enum(['storable', 'consumable', 'service']);
export type ProductType = z.infer<typeof ProductTypeSchema>;

export const CreateProductCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên danh mục không được để trống')
    .regex(
      SIMPLE_NAME_REGEX,
      'Tên danh mục chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt)',
    ),
  parentId: z.string().uuid().optional().nullable(),
});
export type CreateProductCategoryInput = z.infer<
  typeof CreateProductCategorySchema
>;

export const CreateUomSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên đơn vị tính không được để trống')
    .regex(
      SIMPLE_NAME_REGEX,
      'Tên đơn vị tính chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt)',
    ),
  category: z.string().trim().min(1).default('Unit'),
  ratio: z.number().positive().default(1),
  uomType: z.enum(['reference', 'bigger', 'smaller']).default('reference'),
});
export type CreateUomInput = z.infer<typeof CreateUomSchema>;

export const CreateProductVariantSchema = z.object({
  sku: z
    .string()
    .trim()
    .regex(SKU_REGEX, 'SKU không được chứa khoảng trắng hoặc ký tự đặc biệt')
    .optional()
    .nullable(),
  barcode: z
    .string()
    .trim()
    .regex(
      BARCODE_REGEX,
      'Mã vạch không được chứa khoảng trắng hoặc ký tự đặc biệt',
    )
    .optional()
    .nullable(),
  attributes: z.record(z.string()).default({}),
  priceExtra: z.number().default(0),
});

export type CreateProductVariantInput = z.infer<
  typeof CreateProductVariantSchema
>;

export const CreateProductTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên sản phẩm không được để trống')
    .regex(PRODUCT_NAME_REGEX, 'Tên sản phẩm không được chứa ký tự đặc biệt'),
  productType: ProductTypeSchema.default('storable'),
  categoryId: z.string().uuid().optional().nullable(),
  uomId: z.string().uuid('Vui lòng chọn đơn vị tính'),
  listPrice: z.number().nonnegative('Giá bán không được âm').default(0),
  standardCost: z.number().nonnegative('Giá vốn không được âm').default(0),
  defaultTaxIds: z.array(z.string().uuid()).default([]),
  sku: z
    .string()
    .trim()
    .regex(SKU_REGEX, 'SKU không được chứa khoảng trắng hoặc ký tự đặc biệt')
    .optional()
    .nullable(),
  barcode: z
    .string()
    .trim()
    .regex(
      BARCODE_REGEX,
      'Mã vạch không được chứa khoảng trắng hoặc ký tự đặc biệt',
    )
    .optional()
    .nullable(),
  description: z.string().optional().nullable(),
  variants: z.array(CreateProductVariantSchema).default([]),
  customFields: z.record(z.unknown()).default({}),
});

export type CreateProductTemplateInput = z.infer<
  typeof CreateProductTemplateSchema
>;
export const UpdateProductTemplateSchema = CreateProductTemplateSchema.partial();
export type UpdateProductTemplateInput = z.infer<
  typeof UpdateProductTemplateSchema
>;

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
