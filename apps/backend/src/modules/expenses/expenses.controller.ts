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
  CreateExpenseSchema,
  CreateExpenseSheetSchema,
  type HrExpenseDto,
  type HrExpenseSheetDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { ExpensesService } from './expenses.service';

@RequireModule('expenses')
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  @RequirePermission('expenses.hr_expense.read')
  listExpenses(@Query('state') state?: string): Promise<HrExpenseDto[]> {
    return this.expensesService.listExpenses({ state });
  }

  @Post()
  @RequirePermission('expenses.hr_expense.create')
  createExpense(@Body() body: unknown): Promise<HrExpenseDto> {
    const parsed = CreateExpenseSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.expensesService.createExpense(parsed.data);
  }

  @Get('sheets')
  @RequirePermission('expenses.hr_expense.read')
  listSheets(@Query('state') state?: string): Promise<HrExpenseSheetDto[]> {
    return this.expensesService.listSheets({ state });
  }

  @Post('sheets')
  @RequirePermission('expenses.hr_expense.create')
  createSheet(@Body() body: unknown): Promise<HrExpenseSheetDto> {
    const parsed = CreateExpenseSheetSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.expensesService.createSheet(parsed.data);
  }

  @Post('sheets/:id/submit')
  @RequirePermission('expenses.hr_expense.write')
  submitSheet(@Param('id') id: string): Promise<HrExpenseSheetDto> {
    return this.expensesService.submitSheet(id);
  }

  @Post('sheets/:id/approve')
  @RequirePermission('expenses.hr_expense.write')
  approveSheet(@Param('id') id: string): Promise<HrExpenseSheetDto> {
    return this.expensesService.approveSheet(id);
  }

  @Post('sheets/:id/refuse')
  @RequirePermission('expenses.hr_expense.write')
  refuseSheet(@Param('id') id: string): Promise<HrExpenseSheetDto> {
    return this.expensesService.refuseSheet(id);
  }

  @Post('sheets/:id/post')
  @RequirePermission('expenses.hr_expense.write')
  postSheet(@Param('id') id: string): Promise<HrExpenseSheetDto> {
    return this.expensesService.postSheetToAccounting(id);
  }

  @Post('sheets/:id/pay')
  @RequirePermission('expenses.hr_expense.write')
  paySheet(@Param('id') id: string): Promise<HrExpenseSheetDto> {
    return this.expensesService.paySheet(id);
  }
}
