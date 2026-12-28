import { Module } from '@nestjs/common';
import { PosController } from './pos.controller';
import { PosKitchenGateway } from './pos-kitchen.gateway';
import { PosService } from './pos.service';

@Module({
  controllers: [PosController],
  providers: [PosService, PosKitchenGateway],
  exports: [PosService],
})
export class PosModule {}
