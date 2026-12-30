'use client';

import React, { useState } from 'react';
import { Download, MoreVertical, Sheet, Upload } from 'lucide-react';
import type { PartnerDto } from '@erp/shared';
import { apiFetch, ApiError } from '@/lib/api-client';

export function ContactDataMenu({ contacts, reload }: { contacts: PartnerDto[]; reload: () => Promise<void> }) {
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<'import' | 'sheet' | null>(null);
  const [preview, setPreview] = useState<{ rows: unknown[]; errors: { row: number; message: string }[] } | null>(null);
  const [name, setName] = useState('Danh bạ');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const file = async (f?: File) => {
    setPreview(null); setError('');
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { setError('Tệp tối đa 5 MB.'); return; }
    setBusy(true);
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
      setPreview(await apiFetch('/contacts/import/preview', { method: 'POST', body: JSON.stringify({ fileName: f.name, content }) }));
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Không đọc được tệp.'); }
    finally { setBusy(false); }
  };
  const table = [
    ['Tên','Email','Số điện thoại','Mã số thuế','Địa chỉ','Thành phố','Quốc gia','Công ty','Khách hàng','Nhà cung cấp','Nhân viên'],
    ...contacts.map(p => [p.name,p.email,p.phone,p.taxCode,p.street,p.city,p.country,
      ...[p.isCompany,p.isCustomer,p.isVendor,p.isEmployee].map(v => v ? '1' : '0')])
  ];
  const exportCsv = () => {
    const cell = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = table.map((r) => r.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'danh-ba.csv'; a.click(); URL.revokeObjectURL(url);
    setMenu(false);
  };
  const save = async () => {
    setBusy(true); setError('');
    try {
      if (dialog === 'import' && preview && !preview.errors.length) {
        await apiFetch('/contacts/import', { method: 'POST', body: JSON.stringify(preview.rows) });
        await reload(); setNotice('Đã nhập dữ liệu Danh bạ.');
      } else if (dialog === 'sheet' && name.trim()) {
        if (contacts.length > 99) throw new Error('Bảng tính hỗ trợ tối đa 99 liên hệ mỗi lần.');
        const cells: Record<string,string> = {};
        table.forEach((row,i) => row.forEach((value,j) => {
          cells[String.fromCharCode(65+j)+(i+1)] = (value ?? '').replace(/^=/, "'=");
        }));
        await apiFetch('/spreadsheet/workbooks', { method: 'POST', body: JSON.stringify({ name: name.trim(), sheets: [{ name: 'Danh bạ', rows: Math.max(5, contacts.length + 1), cols: table[0].length, cells }] }) });
        setNotice('Đã tạo bảng tính Danh bạ.');
      } else return;
      setDialog(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không thực hiện được.'); }
    finally { setBusy(false); }
  };
  const open = (d: 'import' | 'sheet') => { setMenu(false); setError(''); setPreview(null); setDialog(d); };
  return <div className="relative" onKeyDown={e=>{if(e.key==="Escape" && !busy){setMenu(false);setDialog(null);}}} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}>
    <button type="button" title="Thao tác dữ liệu" aria-expanded={menu} onClick={() => setMenu(!menu)} className="rounded border border-slate-300 p-1.5"><MoreVertical className="h-4 w-4" /></button>
    {menu && <div className="absolute left-0 top-full z-30 mt-1 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
      <button onClick={() => open('import')} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-slate-100"><Upload className="h-4 w-4" /> Nhập</button>
      <button onClick={exportCsv} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-slate-100"><Download className="h-4 w-4" /> Xuất</button>
      <button onClick={() => open('sheet')} className="flex w-full items-center gap-2 border-t px-3 py-2 text-sm hover:bg-slate-100"><Sheet className="h-4 w-4" /> Bảng tính</button>
    </div>}
    {dialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" className="w-full max-w-lg space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <h2 className="font-semibold">{dialog === 'import' ? 'Nhập liên hệ từ CSV hoặc Excel' : 'Tạo bảng tính Danh bạ'}</h2>
        {dialog === 'import' ? <>
          <a href="/danh-ba-mau.csv" download className="inline-flex items-center gap-2 text-sm text-teal-700 hover:underline"><Download size={16}/>Tải CSV mẫu (10 liên hệ)</a>
          <p className="text-sm text-slate-600">Cột Tên bắt buộc. Nhập sẽ tạo liên hệ mới, kể cả khi trùng tên.</p>
          <input disabled={busy} type="file" accept=".csv,.xlsx" onChange={(e) => void file(e.target.files?.[0])} className="text-sm" />
          {preview && <div className="max-h-48 overflow-auto text-sm"><p>{preview.rows.length} dòng hợp lệ, {preview.errors.length} dòng lỗi.</p>
            {preview.errors.map((r) => <p key={r.row} className="text-rose-600">Dòng {r.row} · {r.message}</p>)}</div>}
        </> : <label className="block text-sm">Tên bảng tính<input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>}
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex gap-2"><button disabled={busy || (dialog === 'import' ? !preview?.rows.length || !!preview.errors.length : !name.trim())} onClick={() => void save()} className="rounded bg-[#714b67] px-3 py-2 text-sm text-white disabled:opacity-40">{dialog === 'import' ? 'Nhập dữ liệu' : 'Tạo bảng tính'}</button>
          <button disabled={busy} onClick={() => setDialog(null)} className="rounded border px-3 py-2 text-sm">Hủy</button></div>
      </div>
    </div>}
    {notice && <button onClick={() => setNotice('')} className="fixed bottom-4 right-4 z-40 rounded border bg-white p-3 text-sm shadow">{notice} ×</button>}
  </div>;
}
