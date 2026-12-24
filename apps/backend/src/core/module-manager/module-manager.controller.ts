import { Controller, Get, Param, Post } from '@nestjs/common';
import type { IrModuleDto, ModuleActionResponse } from '@erp/shared';
import { RequirePermission } from '../rbac/decorators';
import { ModuleManagerService } from './module-manager.service';

@Controller('apps')
export class ModuleManagerController {
  constructor(private readonly moduleManager: ModuleManagerService) {}

  @Get()
  @RequirePermission('base.ir_module.read')
  async listApps(): Promise<IrModuleDto[]> {
    return this.moduleManager.listApps();
  }

  @Post(':key/install')
  @RequirePermission('base.ir_module.write')
  async install(@Param('key') key: string): Promise<ModuleActionResponse> {
    return this.moduleManager.installModule(key);
  }

  @Post(':key/uninstall')
  @RequirePermission('base.ir_module.write')
  async uninstall(@Param('key') key: string): Promise<ModuleActionResponse> {
    return this.moduleManager.uninstallModule(key);
  }
}
