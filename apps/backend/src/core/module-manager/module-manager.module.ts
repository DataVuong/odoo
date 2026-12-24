import { Module } from '@nestjs/common';
import { ModuleManagerController } from './module-manager.controller';
import { ModuleManagerService } from './module-manager.service';

@Module({
  controllers: [ModuleManagerController],
  providers: [ModuleManagerService],
  exports: [ModuleManagerService],
})
export class ModuleManagerModule {}
