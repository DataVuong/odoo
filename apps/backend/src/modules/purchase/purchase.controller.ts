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
  CreatePurchaseOrderSchema,
  CreatePurchaseRequisitionSchema,
  CreateVendorPricelistSchema,
  type PurchaseOrderDto,
  type PurchaseRequisitionDto,
  type ThreeWayMatchDto,
  type VendorPricelistDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { PurchaseService } from './purchase.service';

@RequireModule('purchase')
@Controller('purchase')
export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  @Get('orders')
  @RequirePermission('purchase.purchase_order.read')
  listOrders(
    @Query('state') state?: string,
    @Query('partnerId') partnerId?: string,
  ): Promise<PurchaseOrderDto[]> {
    return this.purchaseService.listOrders({ state, partnerId });
  }

  @Get('orders/:id')
  @RequirePermission('purchase.purchase_order.read')
  getOrder(@Param('id') id: string): Promise<PurchaseOrderDto> {
    return this.purchaseService.getOrderById(id);
  }

  @Post('orders')
  @RequirePermission('purchase.purchase_order.create')
  createOrder(@Body() body: unknown): Promise<PurchaseOrderDto> {
    const parsed = CreatePurchaseOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.purchaseService.createOrder(parsed.data);
  }

  @Post('orders/:id/send')
  @RequirePermission('purchase.purchase_order.write')
  sendRfq(@Param('id') id: string): Promise<PurchaseOrderDto> {
    return this.purchaseService.sendRfq(id);
  }

  @Post('orders/:id/confirm')
  @RequirePermission('purchase.purchase_order.write')
  confirmOrder(@Param('id') id: string) {
    return this.purchaseService.confirmOrder(id);
  }

  @Post('orders/:id/create-bill')
  @RequirePermission('purchase.purchase_order.write')
  createBill(@Param('id') id: string) {
    return this.purchaseService.createVendorBill(id);
  }

  @Post('orders/:id/done')
  @RequirePermission('purchase.purchase_order.write')
  markDone(@Param('id') id: string): Promise<PurchaseOrderDto> {
    return this.purchaseService.markDone(id);
  }

  @Post('orders/:id/cancel')
  @RequirePermission('purchase.purchase_order.write')
  cancelOrder(@Param('id') id: string): Promise<PurchaseOrderDto> {
    return this.purchaseService.cancelOrder(id);
  }

  @Get('orders/:id/three-way-match')
  @RequirePermission('purchase.purchase_order.read')
  threeWayMatch(@Param('id') id: string): Promise<ThreeWayMatchDto> {
    return this.purchaseService.getThreeWayMatch(id);
  }

  @Get('pricelists')
  @RequirePermission('purchase.purchase_order.read')
  listPricelists(): Promise<VendorPricelistDto[]> {
    return this.purchaseService.listVendorPricelists();
  }

  @Post('pricelists')
  @RequirePermission('purchase.purchase_order.create')
  createPricelist(@Body() body: unknown): Promise<VendorPricelistDto> {
    const parsed = CreateVendorPricelistSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.purchaseService.createVendorPricelist(parsed.data);
  }

  @Get('requisitions')
  @RequirePermission('purchase.purchase_order.read')
  listRequisitions(): Promise<PurchaseRequisitionDto[]> {
    return this.purchaseService.listRequisitions();
  }

  @Post('requisitions')
  @RequirePermission('purchase.purchase_order.create')
  createRequisition(@Body() body: unknown): Promise<PurchaseRequisitionDto> {
    const parsed = CreatePurchaseRequisitionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.purchaseService.createRequisition(parsed.data);
  }
}
