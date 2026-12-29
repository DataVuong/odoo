import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { ManufacturingModule } from '../manufacturing/manufacturing.module';
import { ShopFloorController } from './shop-floor.controller';
import { ShopFloorService } from './shop-floor.service';

@Module({
  imports: [InventoryModule, ManufacturingModule],
  controllers: [ShopFloorController],
  providers: [ShopFloorService],
  exports: [ShopFloorService],
})
export class ShopFloorModule {}
