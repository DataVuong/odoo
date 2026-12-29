import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateReorderingRuleSchema,
  CreateStockLotSchema,
  CreateStockPickingSchema,
  CreateStockWarehouseSchema,
  InventoryAdjustmentSchema,
  ValidateStockPickingSchema,
  type ReorderingRuleDto,
  type StockLocationDto,
  type StockLotDto,
  type StockPickingDto,
  type StockQuantDto,
  type StockWarehouseDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { InventoryService } from './inventory.service';

@RequireModule('inventory')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('warehouses')
  @RequirePermission('inventory.stock_picking.read')
  listWarehouses(): Promise<StockWarehouseDto[]> {
    return this.inventoryService.listWarehouses();
  }

  @Post('warehouses')
  @RequirePermission('inventory.stock_picking.create')
  createWarehouse(@Body() body: unknown): Promise<StockWarehouseDto> {
    const parsed = CreateStockWarehouseSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.inventoryService.createWarehouse(parsed.data);
  }

  @Get('locations')
  @RequirePermission('inventory.stock_picking.read')
  listLocations(): Promise<StockLocationDto[]> {
    return this.inventoryService.listLocations();
  }

  @Get('lots')
  @RequirePermission('inventory.stock_picking.read')
  listLots(@Query('productId') productId?: string): Promise<StockLotDto[]> {
    return this.inventoryService.listLots(productId);
  }

  @Post('lots')
  @RequirePermission('inventory.stock_picking.create')
  createLot(@Body() body: unknown): Promise<StockLotDto> {
    const parsed = CreateStockLotSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.inventoryService.createLot(parsed.data);
  }

  @Get('pickings')
  @RequirePermission('inventory.stock_picking.read')
  listPickings(
    @Query('pickingType') pickingType?: string,
    @Query('state') state?: string,
    @Query('sourceModel') sourceModel?: string,
    @Query('sourceId') sourceId?: string,
  ): Promise<StockPickingDto[]> {
    return this.inventoryService.listPickings({
      pickingType,
      state,
      sourceModel,
      sourceId,
    });
  }

  @Get('pickings/:id')
  @RequirePermission('inventory.stock_picking.read')
  getPicking(@Param('id') id: string): Promise<StockPickingDto> {
    return this.inventoryService.getPickingById(id);
  }

  @Post('pickings')
  @RequirePermission('inventory.stock_picking.create')
  createPicking(@Body() body: unknown): Promise<StockPickingDto> {
    const parsed = CreateStockPickingSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.inventoryService.createPicking(parsed.data);
  }

  @Post('pickings/:id/validate')
  @RequirePermission('inventory.stock_picking.write')
  validatePicking(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<StockPickingDto> {
    const parsed = ValidateStockPickingSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.inventoryService.validatePicking(id, parsed.data);
  }

  @Get('quants')
  @RequirePermission('inventory.stock_picking.read')
  listQuants(
    @Query('productId') productId?: string,
    @Query('locationId') locationId?: string,
  ): Promise<StockQuantDto[]> {
    return this.inventoryService.listQuants({ productId, locationId });
  }

  @Post('adjustments')
  @RequirePermission('inventory.stock_picking.write')
  adjustInventory(@Body() body: unknown): Promise<StockQuantDto> {
    const parsed = InventoryAdjustmentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.inventoryService.createInventoryAdjustment(parsed.data);
  }

  @Get('reordering-rules')
  @RequirePermission('inventory.stock_picking.read')
  listReorderingRules(): Promise<ReorderingRuleDto[]> {
    return this.inventoryService.listReorderingRules();
  }

  @Post('reordering-rules')
  @RequirePermission('inventory.stock_picking.create')
  createReorderingRule(@Body() body: unknown): Promise<ReorderingRuleDto> {
    const parsed = CreateReorderingRuleSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.inventoryService.createReorderingRule(parsed.data);
  }
}
