import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ClosePosSessionSchema,
  CreatePosConfigSchema,
  CreatePosOrderSchema,
  OpenPosSessionSchema,
  TransferPosTableSchema,
  type PosConfigDto,
  type PosFloorDto,
  type PosOrderDto,
  type PosPaymentMethodDto,
  type PosSessionDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { PosService } from './pos.service';

@RequireModule('pos')
@Controller('pos')
export class PosController {
  constructor(private readonly posService: PosService) {}

  @Get('configs')
  @RequirePermission('pos.pos_order.read')
  listConfigs(): Promise<PosConfigDto[]> {
    return this.posService.listConfigs();
  }

  @Post('configs')
  @RequirePermission('pos.pos_session.write')
  createConfig(@Body() body: unknown): Promise<PosConfigDto> {
    const parsed = CreatePosConfigSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.posService.createConfig(parsed.data);
  }

  @Get('payment-methods')
  @RequirePermission('pos.pos_order.read')
  listPaymentMethods(): Promise<PosPaymentMethodDto[]> {
    return this.posService.listPaymentMethods();
  }

  @Get('configs/:configId/floors')
  @RequirePermission('pos.pos_order.read')
  listFloors(@Param('configId') configId: string): Promise<PosFloorDto[]> {
    return this.posService.listFloors(configId);
  }

  @Post('tables/transfer')
  @RequirePermission('pos.pos_order.create')
  transferTable(@Body() body: unknown): Promise<{ ok: boolean }> {
    const parsed = TransferPosTableSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.posService.transferTable(parsed.data);
  }

  @Get('sessions')
  @RequirePermission('pos.pos_order.read')
  listSessions(@Query('configId') configId?: string): Promise<PosSessionDto[]> {
    return this.posService.listSessions(configId);
  }

  @Post('sessions/open')
  @RequirePermission('pos.pos_session.write')
  openSession(@Body() body: unknown): Promise<PosSessionDto> {
    const parsed = OpenPosSessionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.posService.openSession(parsed.data);
  }

  @Get('sessions/:id')
  @RequirePermission('pos.pos_order.read')
  getSessionById(@Param('id') id: string): Promise<PosSessionDto> {
    return this.posService.getSessionById(id);
  }

  @Post('sessions/:id/close')
  @RequirePermission('pos.pos_session.write')
  closeSession(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<PosSessionDto> {
    const parsed = ClosePosSessionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.posService.closeSession(id, parsed.data);
  }

  @Get('orders')
  @RequirePermission('pos.pos_order.read')
  listOrders(
    @Query('sessionId') sessionId?: string,
    @Query('kitchenOnly') kitchenOnly?: string,
  ) {
    return this.posService.listOrders({
      sessionId,
      kitchenOnly: kitchenOnly === 'true',
    });
  }

  @Post('orders')
  @RequirePermission('pos.pos_order.create')
  createOrder(@Body() body: unknown): Promise<PosOrderDto> {
    const parsed = CreatePosOrderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.posService.createOrder(parsed.data);
  }

  @Patch('orders/:id/kitchen-status')
  @RequirePermission('pos.pos_order.create')
  updateKitchenStatus(
    @Param('id') id: string,
    @Body() body: { kitchenStatus?: 'pending' | 'preparing' | 'ready' | 'served' },
  ): Promise<PosOrderDto> {
    if (
      !body.kitchenStatus ||
      !['pending', 'preparing', 'ready', 'served'].includes(body.kitchenStatus)
    ) {
      throw new BadRequestException('Invalid kitchenStatus');
    }
    return this.posService.updateKitchenStatus(id, body.kitchenStatus);
  }
}
