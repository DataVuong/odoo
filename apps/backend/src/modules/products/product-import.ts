import { BadRequestException } from '@nestjs/common';
import {
  CreateProductTemplateSchema,
  type CreateProductTemplateInput,
} from '@erp/shared';
import * as ExcelJS from 'exceljs';
import { Readable } from 'node:stream';

const TYPE_MAP: Record<string, 'storable' | 'consumable' | 'service'> = {
  storable: 'storable',
  'hàng lưu kho': 'storable',
  'hàng lưu kho (storable)': 'storable',
  'tồn kho': 'storable',
  'lưu kho': 'storable',
  'hàng hóa': 'storable',
  consumable: 'consumable',
  'tiêu dùng': 'consumable',
  'tiêu hao': 'consumable',
  service: 'service',
  'dịch vụ': 'service',
};

export async function previewProducts(
  body: { fileName: string; content: string },
  uoms: Array<{ id: string; name: string }>,
  categories: Array<{ id: string; name: string }>,
  taxes: Array<{ id: string; name: string; rate: number }> = [],
) {
  if (
    typeof body?.content !== 'string' ||
    !/\.(csv|xlsx)$/i.test(body.fileName)
  ) {
    throw new BadRequestException('Chọn tệp CSV hoặc XLSX.');
  }
  const data = Buffer.from(body.content, 'base64');
  if (data.length > 5 * 1024 * 1024) {
    throw new BadRequestException('Tệp tối đa 5 MB.');
  }
  const book = new ExcelJS.Workbook();
  try {
    if (/\.xlsx$/i.test(body.fileName)) {
      await book.xlsx.load(data as unknown as ExcelJS.Buffer);
    } else {
      await book.csv.read(Readable.from([data]), { map: (v: string) => v });
    }
  } catch {
    throw new BadRequestException('Không đọc được tệp sản phẩm.');
  }
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount < 2 || sheet.rowCount > 1001) {
    throw new BadRequestException('Cần từ 1 đến 1.000 dòng dữ liệu.');
  }
  const columns = new Map<string, number>();
  sheet
    .getRow(1)
    .eachCell((cell, col) =>
      columns.set(cell.text.trim().toLowerCase(), col),
    );
  const findCol = (...names: string[]) => {
    for (const n of names) {
      const c = columns.get(n);
      if (c) return c;
    }
    return undefined;
  };
  if (!findCol('tên', 'tên sản phẩm', 'name')) {
    throw new BadRequestException('Thiếu cột Tên sản phẩm.');
  }
  if (uoms.length === 0) {
    throw new BadRequestException(
      'Công ty chưa có Đơn vị tính nào. Vui lòng tạo ít nhất 1 ĐVT trước.',
    );
  }

  const uomByName = new Map(uoms.map((u) => [u.name.trim().toLowerCase(), u.id]));
  const catByName = new Map(
    categories.map((c) => [c.name.trim().toLowerCase(), c.id]),
  );
  const taxByName = new Map(
    taxes.map((t) => [t.name.trim().toLowerCase(), t.id]),
  );
  const defaultUomId = uoms[0].id;

  const rows: Array<CreateProductTemplateInput & { categoryName?: string | null }> = [];
  const newCategorySet = new Set<string>();
  const errors: { row: number; message: string }[] = [];

  sheet.eachRow((line, row) => {
    if (row === 1) return;
    const read = (...keys: string[]) => {
      const col = findCol(...keys);
      return col
        ? line
            .getCell(col)
            .text.trim()
            .replace(/^'(?=[=+@-])/, '') || null
        : null;
    };
    const parseNum = (val: string | null) => {
      if (!val) return 0;
      const cleaned = val.replace(/[,\s₫đ]/gi, '');
      const num = Number(cleaned);
      return Number.isFinite(num) ? num : NaN;
    };

    const rawType = read('loại', 'loại sản phẩm', 'producttype')?.toLowerCase();
    const productType = rawType ? TYPE_MAP[rawType] ?? rawType : 'storable';
    const rawUom = read('đơn vị tính', 'đvt', 'uom')?.toLowerCase();
    const uomId = rawUom ? uomByName.get(rawUom) ?? '' : defaultUomId;
    const rawCatText = read('danh mục', 'category');
    const rawCat = rawCatText?.toLowerCase();
    const categoryId = rawCat ? catByName.get(rawCat) ?? null : null;
    const categoryName = !categoryId && rawCatText ? rawCatText : null;
    const rawTax = read('thuế bán ra', 'thuế bán ra mặc định', 'thuế', 'tax')?.toLowerCase();
    const matchedTaxId = rawTax ? taxByName.get(rawTax) : undefined;
    const defaultTaxIds = matchedTaxId ? [matchedTaxId] : [];

    if (rawUom && !uomId) {
      errors.push({
        row,
        message: `Không tìm thấy đơn vị tính "${rawUom}".`,
      });
      return;
    }

    const result = CreateProductTemplateSchema.safeParse({
      name: read('tên', 'tên sản phẩm', 'name'),
      sku: read('sku', 'mã sản phẩm', 'mã'),
      barcode: read('mã vạch', 'barcode'),
      productType,
      uomId,
      categoryId,
      listPrice: parseNum(read('giá bán', 'listprice')),
      standardCost: parseNum(read('giá vốn', 'standardcost')),
      defaultTaxIds,
      description: read('mô tả', 'description'),
    });
    if (result.success) {
      if (categoryName) newCategorySet.add(categoryName);
      rows.push({
        ...result.data,
        ...(categoryName ? { categoryName } : {}),
      });
    } else {
      errors.push({
        row,
        message: result.error.issues.map((i) => i.message).join(', '),
      });
    }
  });

  return { rows, errors, newCategories: Array.from(newCategorySet) };
}
