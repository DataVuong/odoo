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
  CreateBomSchema,
  CreateProductionSchema,
  CreateWorkcenterSchema,
  type MrpBomDto,
  type MrpProductionDto,
  type MrpWorkcenterDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { ManufacturingService } from './manufacturing.service';

@RequireModule('manufacturing')
@Controller('manufacturing')
export class ManufacturingController {
  constructor(private readonly manufacturingService: ManufacturingService) {}

  @Get('workcenters')
  @RequirePermission('manufacturing.mrp_production.read')
  listWorkcenters(): Promise<MrpWorkcenterDto[]> {
    return this.manufacturingService.listWorkcenters();
  }

  @Post('workcenters')
  @RequirePermission('manufacturing.mrp_production.create')
  createWorkcenter(@Body() body: unknown): Promise<MrpWorkcenterDto> {
    const parsed = CreateWorkcenterSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.manufacturingService.createWorkcenter(parsed.data);
  }

  @Get('boms')
  @RequirePermission('manufacturing.mrp_production.read')
  listBoms(@Query('all') all?: string): Promise<MrpBomDto[]> {
    return this.manufacturingService.listBoms(all === 'true');
  }

  @Post('boms')
  @RequirePermission('manufacturing.mrp_production.create')
  createBom(@Body() body: unknown): Promise<MrpBomDto> {
    const parsed = CreateBomSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.manufacturingService.createBom(parsed.data);
  }

  @Get('orders')
  @RequirePermission('manufacturing.mrp_production.read')
  listOrders(@Query('state') state?: string): Promise<MrpProductionDto[]> {
    return this.manufacturingService.listProductions({ state });
  }

  @Get('orders/:id')
  @RequirePermission('manufacturing.mrp_production.read')
  getOrder(@Param('id') id: string): Promise<MrpProductionDto> {
    return this.manufacturingService.getProductionById(id);
  }

  @Post('orders')
  @RequirePermission('manufacturing.mrp_production.create')
  createOrder(@Body() body: unknown): Promise<MrpProductionDto> {
    const parsed = CreateProductionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.manufacturingService.createProduction(parsed.data);
  }

  @Post('orders/:id/confirm')
  @RequirePermission('manufacturing.mrp_production.write')
  confirmOrder(@Param('id') id: string): Promise<MrpProductionDto> {
    return this.manufacturingService.confirmProduction(id);
  }

  @Post('orders/:id/complete')
  @RequirePermission('manufacturing.mrp_production.write')
  completeOrder(
    @Param('id') id: string,
    @Body() body?: { qtyProduced?: number },
  ): Promise<MrpProductionDto> {
    return this.manufacturingService.completeProduction(id, body?.qtyProduced);
  }
}
