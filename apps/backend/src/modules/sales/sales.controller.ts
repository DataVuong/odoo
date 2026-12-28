import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  CreatePaymentTermSchema,
  CreateSaleOrderSchema,
  SignSaleOrderPortalSchema,
  UpdateSaleOrderSchema,
  type PaymentTermDto,
  type SaleOrderDto,
} from '@erp/shared';
import type { Response } from 'express';
import {
  Public,
  RequireModule,
  RequirePermission,
} from '../../core/rbac/decorators';
import { SalesService } from './sales.service';

@RequireModule('sales')
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get('payment-terms')
  @RequirePermission('sales.sale_order.read')
  listPaymentTerms(): Promise<PaymentTermDto[]> {
    return this.salesService.listPaymentTerms();
  }

  @Post('payment-terms')
  @RequirePermission('sales.sale_order.write')
  createPaymentTerm(@Body() body: unknown): Promise<PaymentTermDto> {
    const parsed = CreatePaymentTermSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.salesService.createPaymentTerm(parsed.data);
  }

  @Get('orders')
  @RequirePermission('sales.sale_order.read')
  listOrders(
    @Query('search') search?: string,
    @Query('state') state?: string,
    @Query('partnerId') partnerId?: string,
    @Query('opportunityId') opportunityId?: string,
  ): Promise<SaleOrderDto[]> {
    return this.salesService.listOrders({
      search,
      state,
      partnerId,
      opportunityId,
    });
  }

  @Get('orders/:id')
  @RequirePermission('sales.sale_order.read')
  getOrderById(@Param('id') id: string): Promise<SaleOrderDto> {
    return this.salesService.getOrderById(id);
  }

  @Post('orders')
  @RequirePermission('sales.sale_order.create')
  createOrder(@Body() body: unknown): Promise<SaleOrderDto> {
    const parsed = CreateSaleOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.salesService.createOrder(parsed.data);
  }

  @Patch('orders/:id')
  @RequirePermission('sales.sale_order.write')
  updateOrder(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<SaleOrderDto> {
    const parsed = UpdateSaleOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.salesService.updateOrder(id, parsed.data);
  }

  @Post('orders/:id/send')
  @RequirePermission('sales.sale_order.write')
  sendQuotation(@Param('id') id: string): Promise<SaleOrderDto> {
    return this.salesService.sendQuotation(id);
  }

  @Post('orders/:id/confirm')
  @RequirePermission('sales.sale_order.write')
  confirmOrder(@Param('id') id: string): Promise<SaleOrderDto> {
    return this.salesService.confirmOrder(id);
  }

  @Post('orders/:id/lock')
  @RequirePermission('sales.sale_order.write')
  lockOrder(@Param('id') id: string): Promise<SaleOrderDto> {
    return this.salesService.lockOrder(id);
  }

  @Post('orders/:id/cancel')
  @RequirePermission('sales.sale_order.write')
  cancelOrder(@Param('id') id: string): Promise<SaleOrderDto> {
    return this.salesService.cancelOrder(id);
  }

  @Get('orders/:id/pdf')
  @RequirePermission('sales.sale_order.read')
  async downloadPdf(
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const order = await this.salesService.getOrderById(id);
    const buffer = await this.salesService.generateQuotationPdf(order);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${order.code.replace(/\//g, '-')}.pdf"`,
    );
    res.send(buffer);
  }

  // ---- Customer Portal (Public by token) ----

  @Public()
  @Get('portal/:token')
  getPortalQuotation(@Param('token') token: string): Promise<SaleOrderDto> {
    return this.salesService.getByPortalToken(token);
  }

  @Public()
  @Post('portal/:token/sign')
  signPortalQuotation(
    @Param('token') token: string,
    @Body() body: unknown,
  ): Promise<SaleOrderDto> {
    const parsed = SignSaleOrderPortalSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.salesService.signByPortalToken(token, parsed.data);
  }

  @Public()
  @Get('portal/:token/pdf')
  async downloadPortalPdf(
    @Param('token') token: string,
    @Res() res: Response,
  ): Promise<void> {
    const order = await this.salesService.getByPortalToken(token);
    const buffer = await this.salesService.generateQuotationPdf(order);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${order.code.replace(/\//g, '-')}.pdf"`,
    );
    res.send(buffer);
  }
}
