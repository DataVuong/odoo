'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, ChartLine, Circle, Sheet, List, Table2, X } from 'lucide-react';
import type { CrmLeadDto, CrmStageDto, SpreadsheetWorkbookDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

type Measure = 'count' | 'revenue' | 'weighted' | 'days';
type View = 'graph' | 'pivot' | 'cohort' | 'list';
type Chart = 'bar' | 'line' | 'pie';
type Group = 'stage' | 'month' | 'state';
const measures: Record<Measure, string> = { count: 'Số cơ hội', revenue: 'Doanh thu dự kiến', weighted: 'Doanh thu theo tỷ lệ', days: 'Số ngày đến khi chốt dự kiến' };
const groups: Record<Group, string> = { stage: 'Giai đoạn', month: 'Tháng đóng dự kiến', state: 'Trạng thái' };
const colors = ['#459bff', '#e35d73', '#00bfa5', '#a279c7', '#e6a23c', '#65869c'];
const format = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const month = (date?: string | null) => date ? date.slice(0, 7) : 'none';
const monthLabel = (key: string) => key === 'none' ? 'Không' : `tháng ${Number(key.slice(5, 7))} ${key.slice(0, 4)}`;
const valueOf = (l: CrmLeadDto, measure: Measure) => {
  if (measure === 'revenue') return l.expectedRevenue;
  if (measure === 'weighted') return l.weightedRevenue;
  if (measure === 'days') return l.expectedClosing ? Math.max(0, (new Date(l.expectedClosing).getTime() - new Date(l.createdAt).getTime()) / 86400000) : 0;
  return 1;
};
const aggregate = (rows: CrmLeadDto[], measure: Measure) => {
  if (measure === 'days') {
    const dated = rows.filter((l) => l.expectedClosing);
    return dated.length ? dated.reduce((n, l) => n + valueOf(l, measure), 0) / dated.length : 0;
  }
  return rows.reduce((n, l) => n + valueOf(l, measure), 0);
};
const groupKey = (l: CrmLeadDto, group: Group) => group === 'stage' ? l.stageId ?? 'none' : group === 'month' ? month(l.expectedClosing) : l.state;

export default function PipelineAnalysis() {
  const [leads, setLeads] = useState<CrmLeadDto[]>([]);
  const [stages, setStages] = useState<CrmStageDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [dateField, setDateField] = useState<'created' | 'closing'>('created');
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [measure, setMeasure] = useState<Measure>('count');
  const [view, setView] = useState<View>('graph');
  const [chart, setChart] = useState<Chart>('bar');
  const [stacked, setStacked] = useState(true);
  const [ascending, setAscending] = useState(true);
  const [group, setGroup] = useState<Group>('stage');
  const [subgroup, setSubgroup] = useState<Group>('month');
  const [hidden, setHidden] = useState<string[]>([]);
  const [detail, setDetail] = useState<{ label: string; rows: CrmLeadDto[] } | null>(null);
  const [insertOpen, setInsertOpen] = useState(false);
  const [workbooks, setWorkbooks] = useState<SpreadsheetWorkbookDto[]>([]);
  const [bookId, setBookId] = useState('new');
  const [graphName, setGraphName] = useState('Cơ hội');
  const [bookSearch, setBookSearch] = useState('');
  const [bookLoading, setBookLoading] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [insertError, setInsertError] = useState('');
  const [inserted, setInserted] = useState<string | null>(null);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [dashboardName, setDashboardName] = useState('');
  const [dashboardSection, setDashboardSection] = useState('');
  const [sectionOpen, setSectionOpen] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([apiFetch<CrmLeadDto[]>('/crm/leads'), apiFetch<CrmStageDto[]>('/crm/stages')])
      .then(([l, s]) => { if (live) { setLeads(l); setStages(s); } })
      .catch((err) => { if (live) setError(err instanceof ApiError ? err.message : 'Không tải được báo cáo.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  const filtered = useMemo(() => leads.filter((l) => {
    const date = dateField === 'created' ? l.createdAt : l.expectedClosing;
    const q = search.trim().toLocaleLowerCase('vi');
    return l.type === 'opportunity' && !l.isArchived && (stateFilter === 'all' || l.state === stateFilter) && (!year || date?.startsWith(year)) &&
      (!q || [l.name, l.contactName, l.email].some((v) => v?.toLocaleLowerCase('vi').includes(q)));
  }), [leads, year, dateField, search, stateFilter]);

  const report = useMemo(() => {
    const label = (key: string, g: Group) => g === 'stage' ? stages.find((s) => s.id === key)?.name ?? 'Không' :
      g === 'month' ? monthLabel(key) : ({ active: 'Đang mở', won: 'Đạt', lost: 'Không đạt' }[key] ?? key);
    const keys = [...new Set(filtered.map((l) => groupKey(l, group)))];
    const subkeys = [...new Set(filtered.map((l) => groupKey(l, subgroup)))].sort();
    const rows = keys.map((key) => {
      const items = filtered.filter((l) => groupKey(l, group) === key);
      const values: Record<string, number> = {};
      for (const sub of subkeys) {
        const matching = items.filter((l) => groupKey(l, subgroup) === sub);
        values[sub] = aggregate(matching, measure);
      }
      return { key, name: label(key, group), values, items, total: aggregate(items, measure) };
    }).sort((a, b) => {
      const order = group === 'stage' ? stages.findIndex((s) => s.id === a.key) - stages.findIndex((s) => s.id === b.key) : a.name.localeCompare(b.name, 'vi');
      return ascending ? order : -order;
    });
    const series = subkeys.map((key) => ({ key, name: label(key, subgroup) }));
    return { rows, series };
  }, [filtered, group, subgroup, measure, stages, ascending]);

  const drill = (key: string, sub?: string) => {
    const row = report.rows.find((r) => r.key === key);
    if (row) setDetail({ label: row.name, rows: sub === undefined ? row.items : row.items.filter((l) => groupKey(l, subgroup) === sub) });
  };
  const openInsert = async () => {
    setInsertOpen(true);
    setBookId('new');
    setBookSearch('');
    setInsertError('');
    setBookLoading(true);
    try { setWorkbooks(await apiFetch<SpreadsheetWorkbookDto[]>('/spreadsheet/workbooks')); }
    catch (err) { setInsertError(err instanceof ApiError ? err.message : 'Không tải được bảng tính.'); }
    finally { setBookLoading(false); }
  };
  const insertReport = async (createDashboard = false) => {
    if (!graphName.trim()) { setInsertError('Nhập tên biểu đồ.'); return; }
    if (bookId === 'new' && !createDashboard) {
      setDashboardName(graphName.trim());
      setDashboardSection('');
      setSectionOpen(false);
      setDashboardOpen(true);
      return;
    }
    if (createDashboard && !dashboardName.trim()) { setInsertError('Nhập tên bảng điều khiển.'); return; }
    setInserting(true);
    setInsertError('');
    try {
      const book = bookId === 'new' ? null : await apiFetch<SpreadsheetWorkbookDto>(`/spreadsheet/workbooks/${bookId}`);
      const sheets = book?.sheets.map((s) => ({ ...s, cells: { ...s.cells } })) ??
        [{ name: 'Báo cáo', rows: 20, cols: 6, cells: {} as Record<string, string> }];
      const sheet = sheets[0];
      const last = Math.max(0, ...Object.keys(sheet.cells).map((ref) => Number(ref.match(/\d+$/)?.[0] ?? 0)));
      const table: (string | number)[][] = [
        [graphName.trim()], [groups[group], groups[subgroup], measures[measure]],
        ...report.rows.flatMap((r) => report.series.map((s) => [r.name, s.name, r.values[s.key] ?? 0])),
      ];
      const start = last ? last + 2 : 1;
      if (start + table.length - 1 > 100) throw new Error('Bảng tính đã đầy. Hãy chọn bảng tính trống.');
      table.forEach((row, i) => row.forEach((value, j) => {
        const text = String(value);
        sheet.cells[String.fromCharCode(65 + j) + (start + i)] = typeof value === 'string' && /^[=+@\-]/.test(text) ? "'" + text : text;
      }));
      sheet.rows = Math.max(sheet.rows, start + table.length - 1);
      sheet.cols = Math.max(sheet.cols, 3);
      sheet.charts = [...(sheet.charts ?? []), {
        name: graphName.trim(), kind: chart,
        categories: report.rows.map((r) => r.name),
        series: report.series.filter((s) => !hidden.includes(s.key)).map((s) => ({
          name: s.name, values: report.rows.map((r) => r.values[s.key] ?? 0),
        })),
      }];
      const result = await apiFetch<SpreadsheetWorkbookDto>(book ? `/spreadsheet/workbooks/${book.id}` : '/spreadsheet/workbooks', {
        method: book ? 'PATCH' : 'POST',
        body: JSON.stringify(book ? { sheets } : {
          name: dashboardName.trim(), description: dashboardSection.trim() || null,
          isDashboardPinned: true, sheets,
        }),
      });
      setInserted(result.id);
      setDashboardOpen(false);
      setInsertOpen(false);
    } catch (err) { setInsertError(err instanceof Error ? err.message : 'Không chèn được báo cáo.'); }
    finally { setInserting(false); }
  };
  const graphRows = report.rows.map((r) => {
    const row: Record<string, string | number> = { name: r.name, key: r.key, total: r.total };
    report.series.forEach((s, i) => { row['s' + i] = r.values[s.key] ?? 0; });
    return row;
  });
  const toggleSeries = (key: string) => setHidden((old) => old.includes(key) ? old.filter((k) => k !== key) : [...old, key]);
  const clickPoint = (data: unknown, sub?: string) => {
    const point = data as { key?: string; payload?: { key?: string } };
    const key = point?.key ?? point?.payload?.key;
    if (key) drill(key, sub);
  };
  const chartProps = { data: graphRows, margin: { top: 20, right: 30, bottom: 15, left: 15 } };
  const axes = <><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="name" /><YAxis /><Tooltip /></>;
  const series = report.series.map((s, i) => ({ ...s, dataKey: 's' + i, color: colors[i % colors.length] })).filter((s) => !hidden.includes(s.key));

  return <ProtectedShell>
    <div className="border-b border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold">Phân tích quy trình</h1>
        <div className="flex flex-1 flex-wrap items-center gap-2 rounded-lg border border-slate-300 p-1.5">
          {year && <button onClick={() => setYear('')} className="rounded bg-[#714b67]/10 px-2 py-1 text-xs text-[#714b67]">{dateField === 'created' ? 'Được tạo vào' : 'Ngày đóng'}: {year} ×</button>}
          <input placeholder="Tìm kiếm..." value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-24 flex-1 px-2 text-sm outline-none" />
          <details className="relative"><summary className="cursor-pointer px-2 text-sm">Lọc / Gom nhóm</summary>
            <div className="absolute right-0 z-20 w-60 space-y-2 rounded-lg border bg-white p-3 shadow-lg text-sm">
              <label className="block">Trường ngày<select value={dateField} onChange={(e) => setDateField(e.target.value as typeof dateField)} className="block w-full border p-1"><option value="created">Ngày tạo</option><option value="closing">Ngày đóng</option></select></label>
              <label className="block">Năm<input type="number" placeholder="Tất cả" value={year} onChange={(e) => setYear(e.target.value)} className="block w-full border p-1" /></label>
              <label className="block">Trạng thái<select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="block w-full border p-1">
                <option value="all">Tất cả</option><option value="active">Đang mở</option><option value="won">Đạt</option><option value="lost">Không đạt</option>
              </select></label>
              {([['Trục ngang', group, setGroup], ['Nhóm phụ', subgroup, setSubgroup]] as const).map(([label, val, setter]) => <label key={label} className="block">{label}<select value={val} onChange={(e) => setter(e.target.value as Group)} className="block w-full border p-1">{Object.entries(groups).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>)}
            </div>
          </details>
          {stateFilter !== 'all' && <button onClick={() => setStateFilter('all')} className="rounded bg-[#714b67]/10 px-2 py-1 text-xs">Trạng thái ×</button>}
        </div>
        <div className="flex gap-1">{([['graph', BarChart3, 'Biểu đồ'], ['pivot', Table2, 'Pivot'], ['cohort', Table2, 'Cohort'], ['list', List, 'Danh sách']] as const).map(([v, Icon, label]) =>
          <button key={v} title={label} aria-label={label} onClick={() => setView(v)} className={`rounded border p-2 ${view === v ? 'bg-[#714b67] text-white' : 'border-slate-200'}`}><Icon className="h-4 w-4" /></button>)}</div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <select value={measure} onChange={(e) => setMeasure(e.target.value as Measure)} className="rounded bg-[#714b67] px-3 py-2 text-white" aria-label="Chỉ số đo lường">{Object.entries(measures).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button onClick={() => void openInsert()} className="flex items-center gap-1 rounded border border-slate-300 px-3 py-2"><Sheet className="h-4 w-4" /> Bảng tính</button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {view === 'graph' && <>
            {chart === 'bar' && <label className="flex items-center gap-1"><input type="checkbox" checked={stacked} onChange={(e) => setStacked(e.target.checked)} /> Chồng</label>}
            <button onClick={() => setAscending(!ascending)} className="rounded border px-2 py-1">{ascending ? '↑ Tăng dần' : '↓ Giảm dần'}</button>
            {([['bar', BarChart3], ['line', ChartLine], ['pie', Circle]] as const).map(([c, Icon]) => <button key={c} title={c} onClick={() => setChart(c)} className={`rounded border p-2 ${chart === c ? 'bg-[#714b67]/15' : ''}`}><Icon className="h-4 w-4" /></button>)}
          </>}
        </div>
      </div>
    </div>
    <div className="p-4">
      {loading ? <p>Đang tải báo cáo...</p> : error ? <p className="text-rose-700">{error}</p> : !filtered.length ? <p className="rounded bg-white p-5 text-slate-500">Không có cơ hội phù hợp.</p> : <>
        {view === 'graph' && <div className="rounded-xl border border-slate-200 bg-white p-3">
          <ResponsiveContainer width="100%" height={460}>
            {chart === 'bar' ? <ComposedChart {...chartProps}>{axes}
              {series.map((s) => <Bar key={s.key} dataKey={s.dataKey} name={s.name} fill={s.color} stackId={stacked ? 'stack' : undefined} onClick={(data) => clickPoint(data, s.key)} />)}
              <Line dataKey="total" name="Tổng" stroke="#64748b" onClick={(data) => clickPoint(data)} />
            </ComposedChart> : chart === 'line' ? <LineChart {...chartProps}>{axes}
              {series.map((s) => <Line key={s.key} dataKey={s.dataKey} name={s.name} stroke={s.color} onClick={(data) => clickPoint(data, s.key)} />)}
              <Line dataKey="total" name="Tổng" stroke="#64748b" onClick={(data) => clickPoint(data)} />
            </LineChart> : <PieChart><Tooltip /><Pie data={graphRows} dataKey="total" nameKey="name" outerRadius={165} label onClick={(data) => clickPoint(data)}>
              {graphRows.map((r, i) => <Cell key={String(r.key)} fill={colors[i % colors.length]} />)}
            </Pie></PieChart>}
          </ResponsiveContainer>
          {chart !== 'pie' && <div className="flex flex-wrap justify-center gap-3">{report.series.map((s, i) => <button key={s.key} onClick={() => toggleSeries(s.key)} className={`flex items-center gap-1 text-xs ${hidden.includes(s.key) ? 'opacity-40 line-through' : ''}`}><span className="h-3 w-3 rounded" style={{ background: colors[i % colors.length] }} />{s.name}</button>)}<span className="text-xs text-slate-500">● Tổng</span></div>}
        </div>}
        {(view === 'pivot' || view === 'cohort') && <div className="overflow-x-auto rounded bg-white"><table className="w-full text-left text-sm"><thead><tr><th className="p-3">{view === 'cohort' ? 'Tháng tạo' : groups[group]}</th>
          {(view === 'cohort' ? [...new Set(filtered.map((l) => month(l.expectedClosing)))].sort().map((k) => ({ key: k, name: monthLabel(k) })) : report.series).map((s) => <th key={s.key} className="p-3">{s.name}</th>)}<th className="p-3">Tổng</th></tr></thead>
          <tbody>{view === 'pivot' ? report.rows.map((r) => <tr key={r.key} className="border-t"><td className="p-3">{r.name}</td>{report.series.map((s) => <td key={s.key} className="p-3"><button onClick={() => drill(r.key, s.key)}>{format(r.values[s.key] ?? 0)}</button></td>)}<td className="p-3">{format(r.total)}</td></tr>) :
            [...new Set(filtered.map((l) => month(l.createdAt)))].sort().map((m) => {
              const rows = filtered.filter((l) => month(l.createdAt) === m);
              return <tr key={m} className="border-t"><td className="p-3">{monthLabel(m)}</td>{[...new Set(filtered.map((l) => month(l.expectedClosing)))].sort().map((c) => {
                const subset = rows.filter((l) => month(l.expectedClosing) === c);
                return <td key={c} className="p-3"><button onClick={() => setDetail({ label: monthLabel(m), rows: subset })}>{format(subset.reduce((n, l) => n + valueOf(l, measure), 0))}</button></td>;
              })}<td className="p-3">{format(rows.reduce((n, l) => n + valueOf(l, measure), 0))}</td></tr>;
            })}</tbody></table></div>}
        {view === 'list' && <LeadList rows={filtered} />}
      </>}
    </div>
    {detail && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"><div className="max-h-[80vh] w-full max-w-3xl overflow-auto rounded-xl bg-white p-4">
      <div className="mb-3 flex justify-between"><h2 className="font-semibold">{detail.label}</h2><button onClick={() => setDetail(null)}><X className="h-5 w-5" /></button></div><LeadList rows={detail.rows} />
    </div></div>}
    {insertOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !inserting && setInsertOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label="Chèn vào bảng tính" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <h2 className="text-lg font-semibold">Chèn vào bảng tính</h2>
          <button type="button" aria-label="Đóng" onClick={() => setInsertOpen(false)}><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 p-4">
          <label className="flex items-center gap-3 text-sm font-medium">Tên biểu đồ
            <input value={graphName} onChange={(e) => setGraphName(e.target.value)} className="flex-1 rounded border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <p className="border-b border-[#714b67] pb-2 text-sm font-semibold text-[#714b67]">Báo cáo tổng quan</p>
          <input placeholder="Tìm kiếm..." value={bookSearch} onChange={(e) => setBookSearch(e.target.value)} className="w-full max-w-md rounded border border-slate-300 px-3 py-2 text-sm" />
          {bookLoading ? <p className="text-sm text-slate-500">Đang tải bảng tính...</p> :
            <div className="flex max-h-72 flex-wrap gap-3 overflow-auto">
              {[{ id: 'new', name: 'Bảng tính trống' }, ...workbooks].filter((b) => b.name.toLocaleLowerCase('vi').includes(bookSearch.toLocaleLowerCase('vi'))).map((b) =>
                <button key={b.id} type="button" onClick={() => setBookId(b.id)} className={`w-36 rounded-lg border-2 p-3 text-left text-sm ${bookId === b.id ? 'border-[#714b67] bg-[#714b67]/5' : 'border-slate-200'}`}>
                  <span className="mb-2 flex h-20 items-center justify-center rounded bg-slate-100"><Sheet className="h-9 w-9 text-emerald-600" /></span>
                  {b.name}
                </button>)}
              {!workbooks.some((b) => b.name.toLocaleLowerCase('vi').includes(bookSearch.toLocaleLowerCase('vi'))) && bookSearch && <p className="text-sm text-slate-500">Không tìm thấy bảng tính.</p>}
            </div>}
          {insertError && <p className="text-sm text-rose-700">{insertError}</p>}
        </div>
        <div className="flex gap-2 border-t border-slate-200 p-4">
          <button disabled={inserting || bookLoading} onClick={() => void insertReport()} className="rounded bg-[#714b67] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{inserting ? 'Đang chèn...' : 'Chèn'}</button>
          <button onClick={() => setInsertOpen(false)} className="rounded border border-slate-300 px-4 py-2 text-sm">Hủy bỏ</button>
        </div>
      </div>
    </div>}
    {dashboardOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <form role="dialog" aria-modal="true" aria-label="Tạo bảng điều khiển mới" onSubmit={(e) => { e.preventDefault(); void insertReport(true); }} className="w-full max-w-3xl rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <h2 className="text-lg font-semibold">Tạo bảng điều khiển mới</h2>
          <button type="button" aria-label="Đóng" onClick={() => { setDashboardOpen(false); setInsertError(''); }}><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 p-4">
          <label className="flex items-center gap-4 text-sm font-medium"><span className="w-24">Tên</span>
            <input autoFocus required value={dashboardName} onChange={(e) => setDashboardName(e.target.value)} className="flex-1 border-b border-slate-300 px-2 py-2" />
          </label>
          <div className="flex items-start gap-4 text-sm font-medium">
            <span className="w-24 py-2">Section</span>
            <div className="relative flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSectionOpen(false); }}>
              <button type="button" aria-expanded={sectionOpen} onClick={() => setSectionOpen(!sectionOpen)} className="flex w-full justify-between border-b border-slate-300 px-2 py-2 text-left">
                {dashboardSection || <span className="text-slate-400">Chọn section...</span>} <span>▾</span>
              </button>
              {sectionOpen && <div className="absolute left-0 right-0 z-10 mt-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                <p className="px-3 py-2 text-slate-500">Chưa có section được cấu hình.</p>
              </div>}
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm font-medium">
            <span className="w-24">Access Groups</span>
            <div className="flex-1 border-b border-slate-200 px-2 py-2 text-slate-400" aria-disabled="true">
              Chưa kết nối nhóm
            </div>
          </div>
          {insertError && <p className="text-sm text-rose-700">{insertError}</p>}
        </div>
        <div className="flex gap-2 border-t border-slate-200 p-4">
          <button disabled={inserting} className="rounded bg-[#714b67] px-4 py-2 text-sm font-semibold text-white">{inserting ? 'Đang lưu...' : 'Lưu'}</button>
          <button type="button" onClick={() => { setDashboardOpen(false); setInsertError(''); }} className="rounded border border-slate-300 px-4 py-2 text-sm">Hủy bỏ</button>
        </div>
      </form>
    </div>}
    {inserted && <div className="fixed bottom-4 right-4 z-40 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-lg">
      <span>Đã chèn dữ liệu báo cáo.</span><a href={`/spreadsheet?workbook=${inserted}`} className="font-semibold text-[#714b67]">Mở bảng tính</a>
      <button aria-label="Đóng thông báo" onClick={() => setInserted(null)}><X className="h-4 w-4" /></button>
    </div>}
  </ProtectedShell>;
}

function LeadList({ rows }: { rows: CrmLeadDto[] }) {
  return <table className="w-full bg-white text-left text-sm"><thead><tr>{['Cơ hội', 'Giai đoạn', 'Doanh thu', 'Xác suất'].map((h) => <th className="p-3" key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((l) => <tr key={l.id} className="border-t"><td className="p-3">{l.name}</td><td className="p-3">{l.stageName ?? 'Không'}</td><td className="p-3">{format(l.expectedRevenue)}</td><td className="p-3">{l.probability}%</td></tr>)}</tbody></table>;
}
