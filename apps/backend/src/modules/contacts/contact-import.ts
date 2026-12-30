import { BadRequestException } from '@nestjs/common';
import { CreatePartnerSchema, type CreatePartnerInput } from '@erp/shared';
import * as ExcelJS from 'exceljs';
import { Readable } from 'node:stream';

export async function previewContacts(body: {fileName: string; content: string}) {
  if (typeof body?.content !== 'string' || !/\.(csv|xlsx)$/i.test(body.fileName))
    throw new BadRequestException('Chọn tệp CSV hoặc XLSX.');
  const data = Buffer.from(body.content, 'base64');
  if (data.length > 5 * 1024 * 1024) throw new BadRequestException('Tệp tối đa 5 MB.');
  const book = new ExcelJS.Workbook();
  try {
    if (/\.xlsx$/i.test(body.fileName)) await book.xlsx.load(data as unknown as ExcelJS.Buffer);
    else await book.csv.read(Readable.from([data]), { map: (v: string) => v });
  } catch {
    throw new BadRequestException('Không đọc được tệp danh bạ.');
  }
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount < 2 || sheet.rowCount > 1001)
    throw new BadRequestException('Cần từ 1 đến 1.000 dòng dữ liệu.');
  const columns = new Map<string,number>();
  sheet.getRow(1).eachCell((cell, col) => columns.set(cell.text.trim().toLowerCase(),col));
  if (!columns.has('tên')) throw new BadRequestException('Thiếu cột Tên.');
  const rows: CreatePartnerInput[] = [];
  const errors: {row:number; message:string}[] = [];
  sheet.eachRow((line,row) => {
    if (row === 1) return;
    const read = (key:string) => {
      const col = columns.get(key);
      return col ? line.getCell(col).text.trim().replace(/^'(?=[=+@-])/, '') || null : null;
    };
    const flag = (key:string) => {
      const value = read(key)?.toLowerCase();
      if (!value) return undefined;
      if (['1','true','có'].includes(value)) return true;
      if (['0','false','không'].includes(value)) return false;
      return value;
    };
    const result = CreatePartnerSchema.safeParse({
      name:read('tên'), phone:read('số điện thoại'), email:read('email'),
      taxCode:read('mã số thuế'), street:read('địa chỉ'), city:read('thành phố'),
      country:read('quốc gia') ?? undefined, isCompany:flag('công ty'),
      isCustomer:flag('khách hàng'), isVendor:flag('nhà cung cấp'), isEmployee:flag('nhân viên'),
    });
    if (result.success) rows.push(result.data);
    else errors.push({row,message:result.error.issues.map(i=>i.message).join(', ')});
  });
  return {rows, errors};
}
