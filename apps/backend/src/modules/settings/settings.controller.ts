import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Param,
} from '@nestjs/common';
import {
  CreateCompanyUserSchema,
  CreateCurrencySchema,
  CreateRoleSchema,
  CreateSequenceSchema,
  CreateTaxSchema,
  SetTaxArchivedSchema,
  SetUserRolesSchema,
  UpdateCompanySchema,
  UpdateRoleSchema,
  type CompanyDto,
  type CompanyUserDto,
  type CurrencyDto,
  type PermissionDto,
  type RoleDto,
  type SequenceDto,
  type TaxDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { SettingsService } from './settings.service';

@RequireModule('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('company')
  @RequirePermission('settings.res_company.read')
  async getCompany(): Promise<CompanyDto> {
    return this.settingsService.getActiveCompany();
  }

  @Patch('company')
  @RequirePermission('settings.res_company.write')
  async updateCompany(@Body() body: unknown): Promise<CompanyDto> {
    const parsed = UpdateCompanySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.updateActiveCompany(parsed.data);
  }

  @Get('roles')
  @RequirePermission('settings.res_company.read')
  async listRoles(): Promise<RoleDto[]> {
    return this.settingsService.listRoles();
  }

  @Get('permissions')
  @RequirePermission('settings.res_company.read')
  async listPermissions(): Promise<PermissionDto[]> {
    return this.settingsService.listPermissions();
  }

  @Post('roles')
  @RequirePermission('settings.res_company.write')
  async createRole(@Body() body: unknown): Promise<RoleDto> {
    const parsed = CreateRoleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.createRole(parsed.data);
  }

  @Patch('roles/:id')
  @RequirePermission('settings.res_company.write')
  async updateRole(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<RoleDto> {
    const parsed = UpdateRoleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.updateRole(id, parsed.data);
  }

  @Delete('roles/:id')
  @RequirePermission('settings.res_company.write')
  async deleteRole(@Param('id') id: string): Promise<{ id: string }> {
    return this.settingsService.deleteRole(id);
  }

  @Get('users')
  @RequirePermission('settings.res_company.read')
  async listUsers(): Promise<CompanyUserDto[]> {
    return this.settingsService.listUsers();
  }

  @Post('users')
  @RequirePermission('settings.res_company.write')
  async createUser(@Body() body: unknown): Promise<CompanyUserDto> {
    const parsed = CreateCompanyUserSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.createUser(parsed.data);
  }

  @Patch('users/:userId/roles')
  @RequirePermission('settings.res_company.write')
  async setUserRoles(
    @Param('userId') userId: string,
    @Body() body: unknown,
  ): Promise<CompanyUserDto> {
    const parsed = SetUserRolesSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.setUserRoles(userId, parsed.data.roleIds);
  }

  @Get('taxes')
  @RequirePermission('settings.account_tax.read')
  async listTaxes(): Promise<TaxDto[]> {
    return this.settingsService.listTaxes();
  }

  @Post('taxes')
  @RequirePermission('settings.account_tax.create')
  async createTax(@Body() body: unknown): Promise<TaxDto> {
    const parsed = CreateTaxSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.createTax(parsed.data);
  }

  @Patch('taxes/:id/archive')
  @RequirePermission('settings.account_tax.write')
  async setTaxArchived(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<TaxDto> {
    const parsed = SetTaxArchivedSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.setTaxArchived(id, parsed.data.isArchived);
  }

  @Get('currencies')
  @RequirePermission('settings.res_company.read')
  async listCurrencies(): Promise<CurrencyDto[]> {
    return this.settingsService.listCurrencies();
  }

  @Post('currencies')
  @RequirePermission('settings.res_company.write')
  async upsertCurrency(@Body() body: unknown): Promise<CurrencyDto> {
    const parsed = CreateCurrencySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.upsertCurrency(parsed.data);
  }

  @Get('sequences')
  @RequirePermission('settings.ir_sequence.read')
  async listSequences(): Promise<SequenceDto[]> {
    return this.settingsService.listSequences();
  }

  @Post('sequences')
  @RequirePermission('settings.ir_sequence.create')
  async createSequence(@Body() body: unknown): Promise<SequenceDto> {
    const parsed = CreateSequenceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.settingsService.createSequence(parsed.data);
  }
}
