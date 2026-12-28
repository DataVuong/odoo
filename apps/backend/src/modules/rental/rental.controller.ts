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
  CreateRentalOrderSchema,
  ReturnRentalOrderSchema,
  type RentalOrderDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { RentalService } from './rental.service';

@RequireModule('rental')
@Controller('rental')
export class RentalController {
  constructor(private readonly rentalService: RentalService) {}

  @Get('schedule')
  @RequirePermission('rental.rental_order.read')
  getSchedule(@Query('from') from?: string, @Query('to') to?: string) {
    return this.rentalService.getSchedule(from, to);
  }

  @Get('orders')
  @RequirePermission('rental.rental_order.read')
  listOrders(
    @Query('state') state?: string,
    @Query('partnerId') partnerId?: string,
  ): Promise<RentalOrderDto[]> {
    return this.rentalService.listOrders({ state, partnerId });
  }

  @Get('orders/:id')
  @RequirePermission('rental.rental_order.read')
  getOrderById(@Param('id') id: string): Promise<RentalOrderDto> {
    return this.rentalService.getOrderById(id);
  }

  @Post('orders/:id/cancel')
  @RequirePermission('rental.rental_order.write')
  cancelOrder(@Param('id') id: string): Promise<RentalOrderDto> {
    return this.rentalService.cancelOrder(id);
  }

  @Post('orders')
  @RequirePermission('rental.rental_order.create')
  createOrder(@Body() body: unknown): Promise<RentalOrderDto> {
    const parsed = CreateRentalOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.rentalService.createOrder(parsed.data);
  }

  @Post('orders/:id/confirm')
  @RequirePermission('rental.rental_order.write')
  confirmOrder(@Param('id') id: string): Promise<RentalOrderDto> {
    return this.rentalService.confirmOrder(id);
  }

  @Post('orders/:id/pickup')
  @RequirePermission('rental.rental_order.write')
  pickupOrder(@Param('id') id: string): Promise<RentalOrderDto> {
    return this.rentalService.pickupOrder(id);
  }

  @Post('orders/:id/return')
  @RequirePermission('rental.rental_order.write')
  returnOrder(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<RentalOrderDto> {
    const parsed = ReturnRentalOrderSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.rentalService.returnOrder(id, parsed.data);
  }
}
