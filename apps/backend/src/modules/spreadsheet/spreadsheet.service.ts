import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateSpreadsheetInput,
  SpreadsheetSheet,
  SpreadsheetWorkbookDto,
  UpdateSpreadsheetInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { HyperFormula } from 'hyperformula';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AccountingService } from '../accounting/accounting.service';

function colIndexToLetter(col: number): string {
  let letter = '';
  let n = col;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  const letters = m[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return { col: col - 1, row: Number(m[2]) - 1 };
}

@Injectable()
export class SpreadsheetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly accounting: AccountingService,
  ) {}

  async listWorkbooks(): Promise<SpreadsheetWorkbookDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.spreadsheetWorkbook.findMany({
      where: { companyId, isArchived: false },
      orderBy: { updatedAt: 'desc' },
    });
    return Promise.all(rows.map((r) => this.toDto(r, true)));
  }

  async getWorkbookById(id: string): Promise<SpreadsheetWorkbookDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.spreadsheetWorkbook.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!row) throw new NotFoundException(`SpreadsheetWorkbook ${id} not found`);
    return this.toDto(row, true);
  }

  async createWorkbook(
    input: CreateSpreadsheetInput,
  ): Promise<SpreadsheetWorkbookDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const created = await this.prisma.spreadsheetWorkbook.create({
      data: {
        companyId,
        name: input.name,
        description: input.description ?? null,
        isTemplate: input.isTemplate,
        isDashboardPinned: input.isDashboardPinned,
        sheets: input.sheets as unknown as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return this.toDto(created, true);
  }

  async updateWorkbook(
    id: string,
    input: UpdateSpreadsheetInput,
  ): Promise<SpreadsheetWorkbookDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.spreadsheetWorkbook.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException(`SpreadsheetWorkbook ${id} not found`);
    }

    const updated = await this.prisma.spreadsheetWorkbook.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.isTemplate !== undefined
          ? { isTemplate: input.isTemplate }
          : {}),
        ...(input.isDashboardPinned !== undefined
          ? { isDashboardPinned: input.isDashboardPinned }
          : {}),
        ...(input.sheets !== undefined
          ? { sheets: input.sheets as unknown as Prisma.InputJsonValue }
          : {}),
        updatedBy: userId ?? null,
      },
    });
    return this.toDto(updated, true);
  }

  async exportXlsx(id: string): Promise<{ buffer: Buffer; fileName: string }> {
    const wbDto = await this.getWorkbookById(id);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Modular ERP';
    workbook.created = new Date();

    for (let sIdx = 0; sIdx < wbDto.sheets.length; sIdx += 1) {
      const sheetDef = wbDto.sheets[sIdx];
      const evalSheet = wbDto.evaluatedSheets?.[sIdx];
      const ws = workbook.addWorksheet(sheetDef.name || `Sheet${sIdx + 1}`);

      for (let r = 0; r < sheetDef.rows; r += 1) {
        const rowValues: Array<string | number | boolean | null> = [];
        for (let c = 0; c < sheetDef.cols; c += 1) {
          const ref = `${colIndexToLetter(c)}${r + 1}`;
          const val = evalSheet?.values[ref] ?? sheetDef.cells[ref] ?? '';
          rowValues.push(val);
        }
        const addedRow = ws.addRow(rowValues);
        if (r === 0) {
          addedRow.font = { bold: true };
        }
      }

      ws.columns.forEach((col) => {
        col.width = 18;
      });
    }

    const arrayBuf = await workbook.xlsx.writeBuffer();
    const safeName = wbDto.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'report';
    return {
      buffer: Buffer.from(arrayBuf),
      fileName: `${safeName}.xlsx`,
    };
  }

  async evaluateSheets(
    companyId: string,
    sheets: SpreadsheetSheet[],
  ): Promise<
    Array<{ name: string; values: Record<string, string | number | boolean | null> }>
  > {
    const result: Array<{
      name: string;
      values: Record<string, string | number | boolean | null>;
    }> = [];

    for (const sheet of sheets) {
      const rows = Math.max(1, sheet.rows || 20);
      const cols = Math.max(1, sheet.cols || 10);
      const grid: Array<Array<string | number | boolean | null>> = Array.from(
        { length: rows },
        () => Array.from({ length: cols }, () => null),
      );

      for (const [ref, rawVal] of Object.entries(sheet.cells || {})) {
        const coord = parseCellRef(ref);
        if (!coord || coord.row >= rows || coord.col >= cols) continue;
        const resolved = await this.resolveErpFunctions(companyId, rawVal);
        if (resolved === '') {
          grid[coord.row][coord.col] = null;
        } else if (
          !resolved.startsWith('=') &&
          !Number.isNaN(Number(resolved)) &&
          resolved.trim() !== ''
        ) {
          grid[coord.row][coord.col] = Number(resolved);
        } else {
          grid[coord.row][coord.col] = resolved;
        }
      }

      const hf = HyperFormula.buildFromArray(grid, {
        licenseKey: 'gpl-v3',
      });

      const values: Record<string, string | number | boolean | null> = {};
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const ref = `${colIndexToLetter(c)}${r + 1}`;
          if (!(ref in (sheet.cells || {}))) continue;
          const cellVal = hf.getCellValue({ sheet: 0, row: r, col: c });
          if (cellVal && typeof cellVal === 'object') {
            values[ref] = String(
              (cellVal as { value?: string; message?: string }).value ||
                (cellVal as { message?: string }).message ||
                '#ERR',
            );
          } else {
            values[ref] = cellVal ?? null;
          }
        }
      }

      hf.destroy();
      result.push({ name: sheet.name, values });
    }

    return result;
  }

  private async resolveErpFunctions(
    companyId: string,
    raw: string,
  ): Promise<string> {
    if (!raw || !raw.startsWith('=') || !/ERP\./i.test(raw)) {
      return raw;
    }

    let expr = raw;
    const fnRegex = /ERP\.([A-Z_]+)\(([^)]*)\)/gi;
    const matches = Array.from(expr.matchAll(fnRegex));

    for (const match of matches) {
      const fullToken = match[0];
      const fnName = match[1].toUpperCase();
      const rawArgs = match[2]
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter((s) => s.length > 0);

      let numericVal = 0;
      if (fnName === 'ACCOUNT_BALANCE') {
        const [accCode, from, to] = rawArgs;
        if (accCode) {
          numericVal = await this.accounting.getAccountBalanceForFormula(
            companyId,
            accCode,
            from,
            to,
          );
        }
      } else if (fnName === 'SALES_TOTAL') {
        const year = rawArgs[0];
        const where: Prisma.SaleOrderWhereInput = {
          companyId,
          isArchived: false,
          state: { in: ['sale', 'done'] },
          ...(year && /^\d{4}$/.test(year)
            ? {
                orderDate: {
                  gte: new Date(`${year}-01-01T00:00:00.000Z`),
                  lte: new Date(`${year}-12-31T23:59:59.999Z`),
                },
              }
            : {}),
        };
        const agg = await this.prisma.saleOrder.aggregate({
          where,
          _sum: { amountTotal: true },
        });
        numericVal = Math.round(agg._sum.amountTotal ?? 0);
      } else if (fnName === 'INVOICE_TOTAL') {
        const moveType = rawArgs[0] || 'out_invoice';
        const agg = await this.prisma.accountMove.aggregate({
          where: {
            companyId,
            isArchived: false,
            state: 'posted',
            moveType,
          },
          _sum: { amountTotal: true },
        });
        numericVal = Math.round(agg._sum.amountTotal ?? 0);
      } else if (fnName === 'EXPENSE_TOTAL') {
        const year = rawArgs[0];
        const agg = await this.prisma.hrExpense.aggregate({
          where: {
            companyId,
            isArchived: false,
            state: { in: ['approved', 'done'] },
            ...(year && /^\d{4}$/.test(year)
              ? {
                  date: {
                    gte: new Date(`${year}-01-01T00:00:00.000Z`),
                    lte: new Date(`${year}-12-31T23:59:59.999Z`),
                  },
                }
              : {}),
          },
          _sum: { amount: true },
        });
        numericVal = Math.round(agg._sum.amount ?? 0);
      } else if (fnName === 'MRR') {
        const agg = await this.prisma.subscription.aggregate({
          where: { companyId, isArchived: false, state: 'active' },
          _sum: { mrrAmount: true },
        });
        numericVal = Math.round(agg._sum.mrrAmount ?? 0);
      }

      expr = expr.replace(fullToken, String(numericVal));
    }

    return expr;
  }

  private async toDto(
    row: Prisma.SpreadsheetWorkbookGetPayload<Record<string, never>>,
    evaluate: boolean,
  ): Promise<SpreadsheetWorkbookDto> {
    const sheets = (row.sheets as unknown as SpreadsheetSheet[]) || [];
    const evaluatedSheets = evaluate
      ? await this.evaluateSheets(row.companyId, sheets)
      : undefined;

    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      description: row.description,
      isTemplate: row.isTemplate,
      isDashboardPinned: row.isDashboardPinned,
      sheets,
      evaluatedSheets,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
