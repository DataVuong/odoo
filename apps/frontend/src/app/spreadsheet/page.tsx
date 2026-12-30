'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { SpreadsheetWorkbookDto } from '@erp/shared';
import { COMPANY_HEADER_DISPLAY } from '@erp/shared';
import { Download, Plus, RefreshCw, Save, Table } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError, getStoredTokens } from '@/lib/api-client';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

function colLetter(c: number): string {
  return String.fromCharCode(65 + c);
}

function formatCellDisplay(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(val);
  }
  return String(val);
}

const ERP_SNIPPETS = [
  { label: 'Doanh thu TK 511', formula: '=ERP.ACCOUNT_BALANCE("511")' },
  { label: 'Chi phí TK 642', formula: '=ERP.ACCOUNT_BALANCE("642")' },
  { label: 'Tiền ngân hàng TK 112', formula: '=ERP.ACCOUNT_BALANCE("112")' },
  { label: 'Tổng Sales 2026', formula: '=ERP.SALES_TOTAL("2026")' },
  { label: 'MRR Thuê bao', formula: '=ERP.MRR()' },
];

export default function SpreadsheetPage() {
  const [workbooks, setWorkbooks] = useState<SpreadsheetWorkbookDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [cells, setCells] = useState<Record<string, string>>({});
  const [evalValues, setEvalValues] = useState<
    Record<string, string | number | boolean | null>
  >({});
  const [selectedRef, setSelectedRef] = useState<string>('B2');
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const activeWb = workbooks.find((w) => w.id === activeId) ?? null;
  const rowsCount = activeWb?.sheets[0]?.rows ?? 12;
  const colsCount = activeWb?.sheets[0]?.cols ?? 6;

  const selectWorkbook = useCallback((wb: SpreadsheetWorkbookDto) => {
    setActiveId(wb.id);
    setCells({ ...(wb.sheets[0]?.cells || {}) });
    setEvalValues({ ...(wb.evaluatedSheets?.[0]?.values || {}) });
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const list = await apiFetch<SpreadsheetWorkbookDto[]>(
        '/spreadsheet/workbooks',
      );
      setWorkbooks(list);
      if (list.length > 0) {
        const requestedId = new URLSearchParams(window.location.search).get('workbook');
        const cur = list.find((w) => w.id === (activeId || requestedId)) || list[0];
        selectWorkbook(cur);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được bảng tính.',
      );
    }
  }, [activeId, selectWorkbook]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateWorkbook = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await apiFetch<SpreadsheetWorkbookDto>(
        '/spreadsheet/workbooks',
        {
          method: 'POST',
          body: JSON.stringify({
            name: newName.trim(),
            sheets: [
              {
                name: 'Sheet1',
                rows: 12,
                cols: 6,
                cells: {
                  A1: 'Chỉ tiêu',
                  B1: 'Giá trị',
                  A2: 'Doanh thu kế toán (TK 511)',
                  B2: '=ERP.ACCOUNT_BALANCE("511")',
                },
              },
            ],
          }),
        },
      );
      setNewName('');
      setWorkbooks((prev) => [created, ...prev]);
      selectWorkbook(created);
      setNoticeMsg(`Đã tạo bảng tính "${created.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không tạo được bảng tính.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndEvaluate = async () => {
    if (!activeWb) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await apiFetch<SpreadsheetWorkbookDto>(
        `/spreadsheet/workbooks/${activeWb.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            sheets: [
              {
                name: activeWb.sheets[0]?.name || 'Sheet1',
                rows: rowsCount,
                cols: colsCount,
                cells,
                charts: activeWb.sheets[0]?.charts,
              },
            ],
          }),
        },
      );
      setWorkbooks((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      selectWorkbook(updated);
      setNoticeMsg('Đã lưu và tính toán lại toàn bộ công thức sống =ERP.*!');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lưu bảng tính lỗi.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportXlsx = async () => {
    if (!activeWb) return;
    const { accessToken, activeCompanyId } = getStoredTokens();
    const headers = new Headers();
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    if (activeCompanyId) headers.set(COMPANY_HEADER_DISPLAY, activeCompanyId);
    const res = await fetch(
      `${API_BASE}/spreadsheet/workbooks/${activeWb.id}/export-xlsx`,
      { headers },
    );
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeWb.name.replace(/\s+/g, '_')}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Table className="h-4 w-4 text-[#714b67]" />
          <select
            value={activeId || ''}
            onChange={(e) => {
              const found = workbooks.find((w) => w.id === e.target.value);
              if (found) selectWorkbook(found);
            }}
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
          >
            {workbooks.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Tên bảng tính mới..."
              className="w-40 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleCreateWorkbook()}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" /> Tạo mới
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving || !activeWb}
            onClick={() => void handleSaveAndEvaluate()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Lưu & Tính công thức
          </button>
          <button
            type="button"
            disabled={!activeWb}
            onClick={() => void handleExportXlsx()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Xuất .xlsx
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {errorMsg}
        </div>
      )}
      {noticeMsg && (
        <div className="w-full border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 sm:px-6">
          {noticeMsg}
        </div>
      )}

      {/* Formula Bar & Quick ERP Function Snippets */}
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-6 space-y-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex w-12 items-center justify-center rounded border border-slate-300 bg-white py-1 font-mono text-xs font-bold text-[#714b67]">
            {selectedRef}
          </span>
          <span className="font-mono text-xs font-bold text-slate-400">fx</span>
          <input
            type="text"
            value={cells[selectedRef] ?? ''}
            onChange={(e) =>
              setCells((prev) => ({ ...prev, [selectedRef]: e.target.value }))
            }
            placeholder='Nhập giá trị hoặc công thức, vd: =SUM(B2:B5) hoặc =ERP.ACCOUNT_BALANCE("511")'
            className="flex-1 rounded border border-slate-300 bg-white px-3 py-1 font-mono text-xs focus:border-[#714b67] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-slate-500">Chèn nhanh hàm ERP:</span>
          {ERP_SNIPPETS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() =>
                setCells((prev) => ({ ...prev, [selectedRef]: s.formula }))
              }
              className="rounded border border-[#714b67]/30 bg-white px-2 py-0.5 font-medium text-[#714b67] hover:bg-[#714b67]/10"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        {activeWb?.sheets[0]?.charts?.map((chart, index) => {
          const data = chart.categories.map((name, i) => Object.fromEntries([
            ['name', name], ...chart.series.map((s, j) => ['s' + j, s.values[i] ?? 0]),
          ]));
          const axes = <><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip /><Legend /></>;
          return <div key={index} className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2 font-semibold">{chart.name}</h2>
            <ResponsiveContainer width="100%" height={280}>
              {chart.kind === 'bar' ? <BarChart data={data}>{axes}{chart.series.map((s, j) => <Bar key={j} dataKey={'s' + j} name={s.name} fill={['#459bff', '#e35d73', '#00bfa5'][j % 3]} />)}</BarChart>
                : chart.kind === 'line' ? <LineChart data={data}>{axes}{chart.series.map((s, j) => <Line key={j} dataKey={'s' + j} name={s.name} stroke={['#459bff', '#e35d73', '#00bfa5'][j % 3]} />)}</LineChart>
                : <PieChart><Tooltip /><Legend /><Pie data={data.map((d) => ({ ...d, value: chart.series.reduce((n, _, j) => n + Number(d['s' + j] ?? 0), 0) }))} dataKey="value" nameKey="name" fill="#714b67" /></PieChart>}
            </ResponsiveContainer>
          </div>;
        })}
        <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-2xs">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-600">
                <th className="w-10 border border-slate-200 py-1.5 text-center font-mono">
                  #
                </th>
                {Array.from({ length: colsCount }).map((_, c) => (
                  <th
                    key={c}
                    className="min-w-[140px] border border-slate-200 px-2 py-1.5 text-center font-mono font-bold"
                  >
                    {colLetter(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rowsCount }).map((_, r) => (
                <tr key={r}>
                  <td className="border border-slate-200 bg-slate-50 py-1.5 text-center font-mono text-[11px] text-slate-500">
                    {r + 1}
                  </td>
                  {Array.from({ length: colsCount }).map((_, c) => {
                    const ref = `${colLetter(c)}${r + 1}`;
                    const isSelected = selectedRef === ref;
                    const raw = cells[ref] ?? '';
                    const isFormula = raw.startsWith('=');
                    const display = isFormula
                      ? formatCellDisplay(evalValues[ref] ?? raw)
                      : raw;

                    return (
                      <td
                        key={ref}
                        onClick={() => setSelectedRef(ref)}
                        className={`cursor-cell border px-2.5 py-1.5 ${
                          isSelected
                            ? 'border-2 border-[#714b67] bg-[#714b67]/5'
                            : 'border-slate-200 hover:bg-slate-50'
                        } ${r === 0 ? 'font-bold bg-slate-50/80' : ''} ${
                          typeof evalValues[ref] === 'number'
                            ? 'text-right font-semibold tabular-nums text-slate-900'
                            : ''
                        }`}
                      >
                        {isSelected ? (
                          <input
                            type="text"
                            value={raw}
                            onChange={(e) =>
                              setCells((prev) => ({
                                ...prev,
                                [ref]: e.target.value,
                              }))
                            }
                            className="w-full bg-transparent text-xs outline-none"
                          />
                        ) : (
                          <span>{display}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ProtectedShell>
  );
}
