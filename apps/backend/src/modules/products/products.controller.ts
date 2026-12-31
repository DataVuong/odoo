import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateProductCategorySchema,
  CreateProductTemplateSchema,
  CreateUomSchema,
  UpdateProductTemplateSchema,
  type PricelistDto,
  type ProductCategoryDto,
  type ProductTemplateDto,
  type UomDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { ProductsService } from './products.service';

@RequireModule('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get('categories')
  @RequirePermission('products.product_template.read')
  async listCategories(): Promise<ProductCategoryDto[]> {
    return this.productsService.listCategories();
  }

  @Post('categories')
  @RequirePermission('products.product_template.create')
  async createCategory(@Body() body: unknown): Promise<ProductCategoryDto> {
    const parsed = CreateProductCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.productsService.createCategory(parsed.data);
  }

  @Patch('categories/:id')
  @RequirePermission('products.product_template.write')
  async updateCategory(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ProductCategoryDto> {
    const parsed = CreateProductCategorySchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.productsService.updateCategory(id, parsed.data);
  }

  @Delete('categories/:id')
  @RequirePermission('products.product_template.delete')
  async deleteCategory(
    @Param('id') id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    return this.productsService.deleteCategory(id);
  }

  @Get('uoms')
  @RequirePermission('products.product_template.read')
  async listUoms(): Promise<UomDto[]> {
    return this.productsService.listUoms();
  }

  @Post('uoms')
  @RequirePermission('products.product_template.create')
  async createUom(@Body() body: unknown): Promise<UomDto> {
    const parsed = CreateUomSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.productsService.createUom(parsed.data);
  }

  @Patch('uoms/:id')
  @RequirePermission('products.product_template.write')
  async updateUom(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<UomDto> {
    const parsed = CreateUomSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.productsService.updateUom(id, parsed.data);
  }

  @Delete('uoms/:id')
  @RequirePermission('products.product_template.delete')
  async deleteUom(
    @Param('id') id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    return this.productsService.deleteUom(id);
  }

  @Get('pricelists')
  @RequirePermission('products.product_template.read')
  async listPricelists(): Promise<PricelistDto[]> {
    return this.productsService.listPricelists();
  }

  @Get()
  @RequirePermission('products.product_template.read')
  async list(
    @Query('search') search?: string,
    @Query('productType') productType?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<ProductTemplateDto[]> {
    return this.productsService.listTemplates({
      search,
      productType,
      categoryId,
    });
  }

  @Get(':id')
  @RequirePermission('products.product_template.read')
  async getById(@Param('id') id: string): Promise<ProductTemplateDto> {
    return this.productsService.getTemplateById(id);
  }

  @Post('import/preview')
  @RequirePermission('products.product_template.create')
  previewImport(@Body() body: { fileName: string; content: string }) {
    return this.productsService.previewImport(body);
  }

  @Post('import')
  @RequirePermission('products.product_template.create')
  importProducts(@Body() body: unknown) {
    if (!Array.isArray(body) || !body.length || body.length > 1000) {
      throw new BadRequestException('Cần từ 1 đến 1.000 sản phẩm.');
    }
    const parsed = body.map((item) => {
      const raw = (item ?? {}) as Record<string, unknown>;
      const categoryName =
        typeof raw.categoryName === 'string' && raw.categoryName.trim()
          ? raw.categoryName.trim()
          : null;
      const r = CreateProductTemplateSchema.safeParse(item);
      if (!r.success) throw new BadRequestException(r.error.flatten());
      return { ...r.data, categoryName };
    });
    return this.productsService.importTemplates(parsed);
  }

  @Post()
  @RequirePermission('products.product_template.create')
  async create(@Body() body: unknown): Promise<ProductTemplateDto> {
    const parsed = CreateProductTemplateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.productsService.createTemplate(parsed.data);
  }

  @Patch(':id')
  @RequirePermission('products.product_template.write')
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ProductTemplateDto> {
    const parsed = UpdateProductTemplateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.productsService.updateTemplate(id, parsed.data);
  }

  @Delete(':id')
  @RequirePermission('products.product_template.delete')
  async archive(
    @Param('id') id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    return this.productsService.archiveTemplate(id);
  }
}
