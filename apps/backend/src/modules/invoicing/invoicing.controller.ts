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
  CreateInvoiceSchema,
  RegisterPaymentSchema,
  type AccountMoveDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { InvoicingService } from './invoicing.service';

@RequireModule('invoicing')
@Controller('invoicing')
export class InvoicingController {
  constructor(private readonly invoicingService: InvoicingService) {}

  @Get('moves')
  @RequirePermission('invoicing.account_move.read')
  list(
    @Query('moveType') moveType?: string,
    @Query('state') state?: string,
    @Query('partnerId') partnerId?: string,
    @Query('sourceModel') sourceModel?: string,
    @Query('sourceId') sourceId?: string,
  ): Promise<AccountMoveDto[]> {
    return this.invoicingService.listInvoices({
      moveType,
      state,
      partnerId,
      sourceModel,
      sourceId,
    });
  }

  @Get('moves/:id')
  @RequirePermission('invoicing.account_move.read')
  getById(@Param('id') id: string): Promise<AccountMoveDto> {
    return this.invoicingService.getInvoiceById(id);
  }

  @Post('moves')
  @RequirePermission('invoicing.account_move.create')
  create(@Body() body: unknown): Promise<AccountMoveDto> {
    const parsed = CreateInvoiceSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.invoicingService.createInvoice(parsed.data);
  }

  @Post('from-sale-order/:saleOrderId')
  @RequirePermission('invoicing.account_move.create')
  createFromSaleOrder(
    @Param('saleOrderId') saleOrderId: string,
  ): Promise<AccountMoveDto> {
    return this.invoicingService.createFromSaleOrder(saleOrderId);
  }

  @Post('from-subscription/:subscriptionId')
  @RequirePermission('invoicing.account_move.create')
  createFromSubscription(
    @Param('subscriptionId') subscriptionId: string,
  ): Promise<AccountMoveDto> {
    return this.invoicingService.createFromSubscription(subscriptionId);
  }

  @Post('from-rental/:rentalOrderId')
  @RequirePermission('invoicing.account_move.create')
  createFromRental(
    @Param('rentalOrderId') rentalOrderId: string,
  ): Promise<AccountMoveDto> {
    return this.invoicingService.createFromRentalOrder(rentalOrderId);
  }

  @Post('moves/:id/post')
  @RequirePermission('invoicing.account_move.write')
  post(@Param('id') id: string): Promise<AccountMoveDto> {
    return this.invoicingService.postInvoice(id);
  }

  @Post('moves/:id/cancel')
  @RequirePermission('invoicing.account_move.write')
  cancel(@Param('id') id: string): Promise<AccountMoveDto> {
    return this.invoicingService.cancelInvoice(id);
  }

  @Post('moves/:id/payments')
  @RequirePermission('invoicing.account_move.write')
  registerPayment(@Param('id') id: string, @Body() body: unknown) {
    const parsed = RegisterPaymentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.invoicingService.registerPayment(id, parsed.data);
  }
}
