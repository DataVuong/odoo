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
  CompleteWorkorderSchema,
  type MrpWorkorderDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { ShopFloorService } from './shop-floor.service';

@RequireModule('shop_floor')
@Controller('shop-floor')
export class ShopFloorController {
  constructor(private readonly shopFloorService: ShopFloorService) {}

  @Get('workorders')
  @RequirePermission('shop_floor.workorder.read')
  listWorkorders(
    @Query('workcenterId') workcenterId?: string,
  ): Promise<MrpWorkorderDto[]> {
    return this.shopFloorService.listWorkorders(workcenterId);
  }

  @Post('workorders/:id/start')
  @RequirePermission('shop_floor.workorder.write')
  start(@Param('id') id: string): Promise<MrpWorkorderDto> {
    return this.shopFloorService.startWorkorder(id);
  }

  @Post('workorders/:id/pause')
  @RequirePermission('shop_floor.workorder.write')
  pause(@Param('id') id: string): Promise<MrpWorkorderDto> {
    return this.shopFloorService.pauseWorkorder(id);
  }

  @Post('workorders/:id/complete')
  @RequirePermission('shop_floor.workorder.write')
  complete(@Param('id') id: string, @Body() body: unknown) {
    const parsed = CompleteWorkorderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.shopFloorService.completeWorkorder(id, parsed.data);
  }
}
