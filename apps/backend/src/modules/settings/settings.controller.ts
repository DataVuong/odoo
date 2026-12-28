import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Param,
} from '@nestjs/common';
import {
  CreateCurrencySchema,
  CreateSequenceSchema,
  CreateTaxSchema,
  SetTaxArchivedSchema,
  UpdateCompanySchema,
  type CompanyDto,
  type CurrencyDto,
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
