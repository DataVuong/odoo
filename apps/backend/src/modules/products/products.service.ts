import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateProductCategoryInput,
  CreateProductTemplateInput,
  CreateUomInput,
  PricelistDto,
  ProductCategoryDto,
  ProductTemplateDto,
  ProductType,
  UomDto,
  UpdateProductTemplateInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { previewProducts } from './product-import';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
  ) {}

  async listTemplates(filters: {
    search?: string;
    productType?: string;
    categoryId?: string;
  }): Promise<ProductTemplateDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.productTemplate.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.productType ? { productType: filters.productType } : {}),
        ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        ...(filters.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { sku: { contains: filters.search, mode: 'insensitive' } },
                { barcode: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { variants: { where: { isArchived: false } } },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.toTemplateDto(r));
  }

  async getTemplateById(id: string): Promise<ProductTemplateDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.productTemplate.findFirst({
      where: { id, companyId, isArchived: false },
      include: { variants: { where: { isArchived: false } } },
    });
    if (!row) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return this.toTemplateDto(row);
  }

  async createTemplate(
    input: CreateProductTemplateInput,
  ): Promise<ProductTemplateDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const created = await this.prisma.productTemplate.create({
      data: {
        companyId,
        name: input.name,
        productType: input.productType,
        categoryId: input.categoryId ?? null,
        uomId: input.uomId,
        listPrice: input.listPrice,
        standardCost: input.standardCost,
        defaultTaxIds: input.defaultTaxIds,
        sku: input.sku ?? null,
        barcode: input.barcode ?? null,
        description: input.description ?? null,
        customFields: input.customFields as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        variants: input.variants.length
          ? {
              create: input.variants.map((v) => ({
                companyId,
                sku: v.sku ?? null,
                barcode: v.barcode ?? null,
                attributes: v.attributes as Prisma.InputJsonValue,
                priceExtra: v.priceExtra,
              })),
            }
          : undefined,
      },
      include: { variants: { where: { isArchived: false } } },
    });

    return this.toTemplateDto(created);
  }

  async previewImport(body: { fileName: string; content: string }) {
    const companyId = this.requireCompanyId();
    const [uoms, categories, taxes] = await Promise.all([
      this.prisma.uom.findMany({
        where: { companyId, isArchived: false },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.productCategory.findMany({
        where: { companyId, isArchived: false },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.accountTax.findMany({
        where: { companyId, type: 'sale', isArchived: false },
        select: { id: true, name: true, rate: true },
      }),
    ]);
    return previewProducts(body, uoms, categories, taxes);
  }

  async importTemplates(
    items: Array<CreateProductTemplateInput & { categoryName?: string | null }>,
  ) {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    return this.prisma.$transaction(async (tx) => {
      const existingCats = await tx.productCategory.findMany({
        where: { companyId },
        select: { id: true, name: true, isArchived: true },
      });
      const catCache = new Map(
        existingCats.map((c) => [c.name.trim().toLowerCase(), c]),
      );

      const created = [];
      for (const input of items) {
        let categoryId = input.categoryId ?? null;
        const newCatName = input.categoryName?.trim();
        if (!categoryId && newCatName) {
          const key = newCatName.toLowerCase();
          const cached = catCache.get(key);
          if (cached) {
            if (cached.isArchived) {
              await tx.productCategory.update({
                where: { id: cached.id },
                data: { isArchived: false },
              });
              cached.isArchived = false;
            }
            categoryId = cached.id;
          } else {
            const cat = await tx.productCategory.create({
              data: { companyId, name: newCatName },
            });
            catCache.set(key, {
              id: cat.id,
              name: cat.name,
              isArchived: false,
            });
            categoryId = cat.id;
          }
        }

        created.push(
          await tx.productTemplate.create({
            data: {
              companyId,
              name: input.name,
              productType: input.productType,
              categoryId,
              uomId: input.uomId,
              listPrice: input.listPrice,
              standardCost: input.standardCost,
              defaultTaxIds: input.defaultTaxIds,
              sku: input.sku ?? null,
              barcode: input.barcode ?? null,
              description: input.description ?? null,
              customFields: input.customFields as Prisma.InputJsonValue,
              createdBy: userId ?? null,
              updatedBy: userId ?? null,
            },
            include: { variants: { where: { isArchived: false } } },
          }),
        );
      }
      return created.map((r) => this.toTemplateDto(r));
    });
  }

  async updateTemplate(
    id: string,
    input: UpdateProductTemplateInput,
  ): Promise<ProductTemplateDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.productTemplate.findFirst({
      where: { id, companyId, isArchived: false },
      include: { variants: { where: { isArchived: false } } },
    });
    if (!existing) {
      throw new NotFoundException(`Product ${id} not found`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.variants) {
        await tx.productVariant.deleteMany({ where: { templateId: id } });
      }

      return tx.productTemplate.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.productType !== undefined
            ? { productType: input.productType }
            : {}),
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.uomId !== undefined ? { uomId: input.uomId } : {}),
          ...(input.listPrice !== undefined
            ? { listPrice: input.listPrice }
            : {}),
          ...(input.standardCost !== undefined
            ? { standardCost: input.standardCost }
            : {}),
          ...(input.defaultTaxIds !== undefined
            ? { defaultTaxIds: input.defaultTaxIds }
            : {}),
          ...(input.sku !== undefined ? { sku: input.sku } : {}),
          ...(input.barcode !== undefined ? { barcode: input.barcode } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.customFields !== undefined
            ? { customFields: input.customFields as Prisma.InputJsonValue }
            : {}),
          updatedBy: userId ?? null,
          ...(input.variants
            ? {
                variants: {
                  create: input.variants.map((v) => ({
                    companyId,
                    sku: v.sku ?? null,
                    barcode: v.barcode ?? null,
                    attributes: v.attributes as Prisma.InputJsonValue,
                    priceExtra: v.priceExtra,
                  })),
                },
              }
            : {}),
        },
        include: { variants: { where: { isArchived: false } } },
      });
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'product.template',
        resId: id,
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['name', 'productType', 'listPrice', 'standardCost', 'sku'],
      });
    }

    return this.toTemplateDto(updated);
  }

  async archiveTemplate(id: string): Promise<{ id: string; isArchived: boolean }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.productTemplate.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException(`Product ${id} not found`);
    }

    await this.prisma.productTemplate.update({
      where: { id },
      data: { isArchived: true },
    });

    return { id, isArchived: true };
  }

  async listCategories(): Promise<ProductCategoryDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.productCategory.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((c) => ({
      id: c.id,
      companyId: c.companyId,
      name: c.name,
      parentId: c.parentId,
    }));
  }

  async createCategory(
    input: CreateProductCategoryInput,
  ): Promise<ProductCategoryDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.productCategory.upsert({
      where: { companyId_name: { companyId, name: input.name } },
      update: { isArchived: false, parentId: input.parentId ?? null },
      create: {
        companyId,
        name: input.name,
        parentId: input.parentId ?? null,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      parentId: row.parentId,
    };
  }

  async updateCategory(
    id: string,
    input: Partial<CreateProductCategoryInput>,
  ): Promise<ProductCategoryDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.productCategory.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy danh mục.');
    }
    if (input.parentId === id) {
      throw new BadRequestException('Danh mục cha không thể là chính nó.');
    }
    if (input.name && input.name !== existing.name) {
      const dup = await this.prisma.productCategory.findFirst({
        where: { companyId, name: input.name, id: { not: id } },
      });
      if (dup) {
        throw new ConflictException(`Danh mục "${input.name}" đã tồn tại.`);
      }
    }
    const row = await this.prisma.productCategory.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      parentId: row.parentId,
    };
  }

  async deleteCategory(
    id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.productCategory.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy danh mục.');
    }
    const activeProductCount = await this.prisma.productTemplate.count({
      where: { companyId, categoryId: id, isArchived: false },
    });
    if (activeProductCount > 0) {
      throw new BadRequestException(
        `Không thể xóa vì đang có ${activeProductCount} sản phẩm thuộc danh mục này.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.productCategory.updateMany({
        where: { companyId, parentId: id },
        data: { parentId: null },
      });
      await tx.productCategory.update({
        where: { id },
        data: { isArchived: true },
      });
    });
    return { id, isArchived: true };
  }

  async listUoms(): Promise<UomDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.uom.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((u) => ({
      id: u.id,
      companyId: u.companyId,
      name: u.name,
      category: u.category,
      ratio: u.ratio,
      uomType: u.uomType as UomDto['uomType'],
    }));
  }

  async createUom(input: CreateUomInput): Promise<UomDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.uom.upsert({
      where: { companyId_name: { companyId, name: input.name } },
      update: {
        isArchived: false,
        category: input.category,
        ratio: input.ratio,
        uomType: input.uomType,
      },
      create: {
        companyId,
        name: input.name,
        category: input.category,
        ratio: input.ratio,
        uomType: input.uomType,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      category: row.category,
      ratio: row.ratio,
      uomType: row.uomType as UomDto['uomType'],
    };
  }

  async updateUom(
    id: string,
    input: Partial<CreateUomInput>,
  ): Promise<UomDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.uom.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy đơn vị tính.');
    }
    if (input.name && input.name !== existing.name) {
      const dup = await this.prisma.uom.findFirst({
        where: { companyId, name: input.name, id: { not: id } },
      });
      if (dup) {
        throw new ConflictException(`Đơn vị tính "${input.name}" đã tồn tại.`);
      }
    }
    const row = await this.prisma.uom.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.ratio !== undefined ? { ratio: input.ratio } : {}),
        ...(input.uomType !== undefined ? { uomType: input.uomType } : {}),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      category: row.category,
      ratio: row.ratio,
      uomType: row.uomType as UomDto['uomType'],
    };
  }

  async deleteUom(id: string): Promise<{ id: string; isArchived: boolean }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.uom.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy đơn vị tính.');
    }
    const activeProductCount = await this.prisma.productTemplate.count({
      where: { companyId, uomId: id, isArchived: false },
    });
    if (activeProductCount > 0) {
      throw new BadRequestException(
        `Không thể xóa vì đang có ${activeProductCount} sản phẩm dùng đơn vị tính này.`,
      );
    }
    await this.prisma.uom.update({
      where: { id },
      data: { isArchived: true },
    });
    return { id, isArchived: true };
  }

  async listPricelists(): Promise<PricelistDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.pricelist.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((p) => ({
      id: p.id,
      companyId: p.companyId,
      name: p.name,
      currency: p.currency,
    }));
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }

  private toTemplateDto(row: {
    id: string;
    companyId: string;
    name: string;
    productType: string;
    categoryId: string | null;
    uomId: string;
    listPrice: number;
    standardCost: number;
    defaultTaxIds: string[];
    sku: string | null;
    barcode: string | null;
    description: string | null;
    customFields: Prisma.JsonValue;
    isArchived: boolean;
    createdAt: Date;
    updatedAt: Date;
    variants: Array<{
      id: string;
      templateId: string;
      sku: string | null;
      barcode: string | null;
      attributes: Prisma.JsonValue;
      priceExtra: number;
    }>;
  }): ProductTemplateDto {
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      productType: row.productType as ProductType,
      categoryId: row.categoryId,
      uomId: row.uomId,
      listPrice: row.listPrice,
      standardCost: row.standardCost,
      defaultTaxIds: row.defaultTaxIds,
      sku: row.sku,
      barcode: row.barcode,
      description: row.description,
      variants: row.variants.map((v) => ({
        id: v.id,
        templateId: v.templateId,
        sku: v.sku,
        barcode: v.barcode,
        attributes: (v.attributes as Record<string, string>) ?? {},
        priceExtra: v.priceExtra,
      })),
      customFields: (row.customFields as Record<string, unknown>) ?? {},
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
