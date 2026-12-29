import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import {
  CreateEquityTransactionSchema,
  CreateOptionGrantSchema,
  CreateShareClassSchema,
  CreateShareholderSchema,
  type CapTableDto,
  type EquityTransactionDto,
  type OptionGrantDto,
  type ShareClassDto,
  type ShareholderDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { EquityService } from './equity.service';

@RequireModule('equity')
@Controller('equity')
export class EquityController {
  constructor(private readonly equityService: EquityService) {}

  @Get('cap-table')
  @RequirePermission('equity.cap_table.read')
  getCapTable(): Promise<CapTableDto> {
    return this.equityService.getCapTable();
  }

  @Get('share-classes')
  @RequirePermission('equity.cap_table.read')
  listShareClasses(): Promise<ShareClassDto[]> {
    return this.equityService.listShareClasses();
  }

  @Post('share-classes')
  @RequirePermission('equity.cap_table.create')
  createShareClass(@Body() body: unknown): Promise<ShareClassDto> {
    const parsed = CreateShareClassSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.equityService.createShareClass(parsed.data);
  }

  @Get('shareholders')
  @RequirePermission('equity.cap_table.read')
  listShareholders(): Promise<ShareholderDto[]> {
    return this.equityService.listShareholders();
  }

  @Post('shareholders')
  @RequirePermission('equity.cap_table.create')
  createShareholder(@Body() body: unknown): Promise<ShareholderDto> {
    const parsed = CreateShareholderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.equityService.createShareholder(parsed.data);
  }

  @Get('transactions')
  @RequirePermission('equity.cap_table.read')
  listTransactions(): Promise<EquityTransactionDto[]> {
    return this.equityService.listTransactions();
  }

  @Post('transactions')
  @RequirePermission('equity.cap_table.create')
  createTransaction(@Body() body: unknown): Promise<EquityTransactionDto> {
    const parsed = CreateEquityTransactionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.equityService.createTransaction(parsed.data);
  }

  @Get('options')
  @RequirePermission('equity.cap_table.read')
  listOptions(): Promise<OptionGrantDto[]> {
    return this.equityService.listOptionGrants();
  }

  @Post('options')
  @RequirePermission('equity.cap_table.create')
  createOption(@Body() body: unknown): Promise<OptionGrantDto> {
    const parsed = CreateOptionGrantSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.equityService.createOptionGrant(parsed.data);
  }
}
