import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import {
  CreateSpreadsheetSchema,
  UpdateSpreadsheetSchema,
  type SpreadsheetWorkbookDto,
} from '@erp/shared';
import type { Response } from 'express';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { SpreadsheetService } from './spreadsheet.service';

@RequireModule('spreadsheet')
@Controller('spreadsheet')
export class SpreadsheetController {
  constructor(private readonly spreadsheetService: SpreadsheetService) {}

  @Get('workbooks')
  @RequirePermission('spreadsheet.workbook.read')
  list(): Promise<SpreadsheetWorkbookDto[]> {
    return this.spreadsheetService.listWorkbooks();
  }

  @Get('workbooks/:id')
  @RequirePermission('spreadsheet.workbook.read')
  getById(@Param('id') id: string): Promise<SpreadsheetWorkbookDto> {
    return this.spreadsheetService.getWorkbookById(id);
  }

  @Post('workbooks')
  @RequirePermission('spreadsheet.workbook.create')
  create(@Body() body: unknown): Promise<SpreadsheetWorkbookDto> {
    const parsed = CreateSpreadsheetSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.spreadsheetService.createWorkbook(parsed.data);
  }

  @Patch('workbooks/:id')
  @RequirePermission('spreadsheet.workbook.write')
  update(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<SpreadsheetWorkbookDto> {
    const parsed = UpdateSpreadsheetSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.spreadsheetService.updateWorkbook(id, parsed.data);
  }

  @Get('workbooks/:id/export-xlsx')
  @RequirePermission('spreadsheet.workbook.read')
  async exportXlsx(@Param('id') id: string, @Res() res: Response) {
    const { buffer, fileName } = await this.spreadsheetService.exportXlsx(id);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(fileName)}"`,
    );
    res.send(buffer);
  }
}
