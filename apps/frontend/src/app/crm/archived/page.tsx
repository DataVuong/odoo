'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CrmLeadDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function ArchivedCrmPage() {
  const [rows, setRows] = useState<CrmLeadDto[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [includeHistory, setIncludeHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    try { setRows(await apiFetch<CrmLeadDto[]>('/crm/leads/archived')); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Không tải được dữ liệu lưu trữ.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const remove = async () => {
    setBusy(true); setError('');
    const failed: string[] = [];
    for (const id of selected) {
      try { await apiFetch(`/crm/leads/archived/${id}?includeHistory=${includeHistory}`, { method: 'DELETE' }); }
      catch (err) { failed.push(id); setError(err instanceof ApiError ? err.message : 'Không xóa được một số bản ghi.'); }
    }
    setSelected(failed); setConfirm(false); setBusy(false); await load();
  };
  return <ProtectedShell><div className="mx-auto max-w-5xl space-y-4 p-5">
    <Link href="/crm" className="text-sm text-[#714b67]">← Pipeline</Link>
    <div className="flex items-center justify-between"><h1 className="text-xl font-bold">CRM đã lưu trữ</h1>
      <button disabled={!selected.length} onClick={() => { setIncludeHistory(false); setConfirm(true); }} className="rounded bg-rose-600 px-3 py-2 text-sm text-white disabled:opacity-40">Xóa vĩnh viễn</button></div>
    {error && <p className="rounded bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {loading ? <p>Đang tải...</p> : !rows.length ? <p className="rounded bg-white p-4">Chưa có cơ hội lưu trữ.</p> :
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <label className="flex gap-2 border-b p-2 text-sm"><input type="checkbox" checked={selected.length === rows.length} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} /> Chọn tất cả</label>
        {rows.map((r) => <label key={r.id} className="flex items-center gap-3 border-b border-slate-100 p-3 text-sm">
          <input type="checkbox" checked={selected.includes(r.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id))} />
          <span className="font-medium">{r.name}</span><span className="text-slate-500">{r.stageName ?? 'Không có giai đoạn'}</span>
        </label>)}
      </div>}
    {confirm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" className="max-w-md space-y-3 rounded-xl bg-white p-5">
        <h2 className="font-semibold">Xóa vĩnh viễn {selected.length} bản ghi?</h2>
        <p className="text-sm">Thao tác này không thể hoàn tác. Bản ghi có báo giá hoặc tệp đính kèm sẽ được giữ lại.</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeHistory} onChange={(e) => setIncludeHistory(e.target.checked)} /> Xóa cả lịch sử trao đổi và hoạt động CRM</label>
        <div className="flex gap-2"><button disabled={busy} onClick={() => void remove()} className="rounded bg-rose-600 px-3 py-2 text-sm text-white">Xác nhận xóa</button>
          <button onClick={() => setConfirm(false)} className="rounded border px-3 py-2 text-sm">Hủy</button></div>
      </div>
    </div>}
  </div></ProtectedShell>;
}
