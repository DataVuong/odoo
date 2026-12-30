'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { BarChart3, Clock, LayoutGrid, List, MoreVertical, Plus, Star, Table2, X } from 'lucide-react';
import type { CrmForecastColumn, CrmLeadDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const money = (n: number) => Math.round(n).toLocaleString('vi-VN') + ' đ';
const shortMoney = (n: number) => n >= 1000000 ? (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M đ' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k đ' : money(n);
const closingFor = (key: string) => {
  if (key === 'none') return null;
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0, 12)).toISOString();
};
const monthKey = (date?: string | null) => date ? date.slice(0, 7) : 'none';
type View = 'kanban' | 'graph' | 'pivot' | 'list';

function ForecastCard({ lead, open, priority }: { lead: CrmLeadDto; open: () => void; priority: (n: number) => void }) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: lead.id });
  const [activity, setActivity] = useState(false);
  useEffect(() => {
    let live = true;
    apiFetch<unknown[]>(`/chatter/crm.lead/${lead.id}/activities`).then((rows) => {
      if (live) setActivity(rows.length > 0);
    }).catch(() => {});
    return () => { live = false; };
  }, [lead.id]);
  return (
    <div ref={setNodeRef} style={{ transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined }}
      className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
      <div {...listeners} {...attributes} onClick={open} className="cursor-grab touch-none">
        <p className="font-semibold text-slate-900">{lead.name}</p>
        {lead.expectedRevenue > 0 && <p className="mt-1 text-sm font-semibold text-[#714b67]">{money(lead.expectedRevenue)}</p>}
        {lead.contactName && <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs">{lead.contactName.slice(0, 1).toUpperCase()}</span>{lead.contactName}
        </p>}
      </div>
      <div className="mt-2 flex items-center gap-1">
        {[1, 2, 3].map((n) => <button key={n} type="button" aria-label={`Ưu tiên ${n} sao`} onClick={() => priority(lead.priority === n ? 0 : n)}>
          <Star className={`h-4 w-4 ${n <= lead.priority ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
        </button>)}
        <Clock className={`ml-2 h-4 w-4 ${activity ? 'text-emerald-600' : 'text-slate-300'}`} />
        {lead.assigneeId && <span title="Nhân viên phụ trách" className="ml-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#714b67] text-xs text-white">NV</span>}
      </div>
    </div>
  );
}

function ForecastColumn({ column, max, add, children }: { column: CrmForecastColumn; max: number; add: () => void; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key });
  return (
    <section ref={setNodeRef} className={`flex min-h-72 w-72 shrink-0 flex-col gap-2 rounded-xl border p-3 ${isOver ? 'border-[#714b67] bg-purple-50' : 'border-slate-200 bg-slate-100'}`}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{column.label}</h2>
        <button type="button" onClick={add} title="Thêm cơ hội" className="rounded p-1 hover:bg-white"><Plus className="h-4 w-4" /></button>
      </div>
      <div className="h-1.5 overflow-hidden rounded bg-slate-200"><div className="h-full bg-[#714b67]" style={{ width: `${max ? column.total / max * 100 : 0}%` }} /></div>
      <p className="text-sm font-semibold text-[#714b67]">{shortMoney(column.total)}</p>
      {children}
    </section>
  );
}

export default function CrmForecastPage() {
  const [columns, setColumns] = useState<CrmForecastColumn[]>([]);
  const [mine, setMine] = useState(true);
  const [upcoming, setUpcoming] = useState(true);
  const [grouped, setGrouped] = useState(true);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>('kanban');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<{ id?: string; name: string; amount: string; probability: string; closing: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    const params = new URLSearchParams({ myOpportunities: String(mine), upcomingClosing: String(upcoming), monthsCount: '4', search: query });
    apiFetch<CrmForecastColumn[]>(`/crm/forecast?${params}`).then((rows) => { if (live) setColumns(rows); })
      .catch((err) => { if (live) setError(err instanceof ApiError ? err.message : 'Không tải được dự báo.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [mine, upcoming, query, revision]);
  const all = useMemo(() => columns.flatMap((c) => c.opportunities), [columns]);
  const visible = grouped ? columns : [{ key: 'all', label: 'Tất cả cơ hội', total: columns.reduce((n, c) => n + c.total, 0), opportunities: all }];
  const max = Math.max(0, ...visible.map((c) => c.total));
  const updateLocal = (id: string, patch: Partial<CrmLeadDto>) => {
    setColumns((old) => {
      const rows = old.flatMap((c) => c.opportunities).map((l) => l.id === id ? { ...l, ...patch } : l);
      return old.map((c) => {
        const opportunities = rows.filter((l) => monthKey(l.expectedClosing) === c.key);
        return { ...c, opportunities, total: opportunities.reduce((n, l) => n + l.weightedRevenue, 0) };
      });
    });
  };
  const persist = async (id: string, patch: Partial<CrmLeadDto>) => {
    const snapshot = columns;
    setError('');
    updateLocal(id, patch);
    try {
      await apiFetch(`/crm/leads/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    } catch (err) {
      setColumns(snapshot);
      setError(err instanceof ApiError ? err.message : 'Không lưu được thay đổi.');
    }
  };
  const onDragEnd = (event: DragEndEvent) => {
    const key = String(event.over?.id ?? '');
    if (!grouped || !columns.some((c) => c.key === key)) return;
    const id = String(event.active.id);
    if (monthKey(all.find((l) => l.id === id)?.expectedClosing) !== key) void persist(id, { expectedClosing: closingFor(key) });
  };
  const open = (l: CrmLeadDto) => setEditor({ id: l.id, name: l.name, amount: String(l.expectedRevenue), probability: String(l.probability), closing: l.expectedClosing?.slice(0, 10) ?? '' });
  const add = (key = 'none') => setEditor({ name: '', amount: '', probability: '10', closing: closingFor(key)?.slice(0, 10) ?? '' });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setSaving(true);
    setError('');
    const data = { name: editor.name.trim(), expectedRevenue: Number(editor.amount), probability: Number(editor.probability), expectedClosing: editor.closing ? new Date(editor.closing + 'T12:00:00Z').toISOString() : null };
    try {
      await apiFetch(editor.id ? `/crm/leads/${editor.id}` : '/crm/leads', { method: editor.id ? 'PATCH' : 'POST', body: JSON.stringify(editor.id ? data : { ...data, type: 'opportunity' }) });
      setEditor(null);
      setRevision((n) => n + 1);
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Không lưu được cơ hội.'); }
    finally { setSaving(false); }
  };
  return <ProtectedShell>
    <div className="border-b border-slate-200 bg-white p-3 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => add()} className="rounded-md bg-[#714b67] px-3 py-2 text-sm font-semibold text-white">+ Mới</button>
        <h1 className="text-lg font-bold">Dự báo</h1>
        <details className="relative"><summary className="cursor-pointer list-none p-1"><MoreVertical className="h-4 w-4" /></summary>
          <button onClick={() => setRevision((n) => n + 1)} className="absolute z-10 rounded border bg-white p-2 text-sm">Làm mới</button>
        </details>
        <div className="flex flex-1 flex-wrap items-center gap-1 rounded-md border border-slate-300 p-1">
          {[[upcoming, () => setUpcoming(!upcoming), 'Hoạt động chốt sắp tới'], [mine, () => setMine(!mine), 'My Opportunities'], [grouped, () => setGrouped(!grouped), 'Ngày đóng dự kiến: Tháng']].map(([on, toggle, label]) => on && <button key={String(label)} onClick={toggle as () => void} className="rounded bg-[#714b67]/10 px-2 py-1 text-xs text-[#714b67]">{String(label)} ×</button>)}
          <input placeholder="Tìm kiếm..." value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-24 flex-1 px-2 text-sm outline-none" />
        </div>
        <div className="flex gap-1">
          {([['kanban', LayoutGrid, 'Kanban'], ['graph', BarChart3, 'Biểu đồ'], ['pivot', Table2, 'Pivot'], ['list', List, 'Danh sách']] as const).map(([v, Icon, label]) =>
            <button key={v} title={label} aria-label={label} onClick={() => setView(v)} className={`rounded border p-2 ${view === v ? 'border-[#714b67] bg-[#714b67]/10 text-[#714b67]' : 'border-slate-200'}`}><Icon className="h-4 w-4" /></button>)}
        </div>
      </div>
      <div className="mt-2 flex gap-3 text-xs text-slate-600">
        <label><input type="checkbox" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} /> Chốt sắp tới</label>
        <label><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Cơ hội của tôi</label>
        <label><input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} /> Nhóm theo tháng</label>
      </div>
    </div>
    {error && <p className="m-3 rounded bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {loading ? <p className="p-4">Đang tải dự báo...</p> : view === 'kanban' ?
      <DndContext sensors={sensors} onDragEnd={onDragEnd}><div className="flex gap-3 overflow-x-auto p-4">
        {visible.map((c) => <ForecastColumn key={c.key} column={c} max={max} add={() => add(c.key)}>
          {c.opportunities.map((l) => <ForecastCard key={l.id} lead={l} open={() => open(l)} priority={(priority) => void persist(l.id, { priority })} />)}
          {!c.opportunities.length && <p className="text-xs text-slate-500">Chưa có cơ hội</p>}
        </ForecastColumn>)}
      </div></DndContext> :
      <div className="space-y-3 p-4">
        {view === 'graph' ? visible.map((c) => <div key={c.key} className="rounded bg-white p-3">
          <p className="text-sm">{c.label} · {money(c.total)}</p>
          <div className="mt-2 h-5 rounded bg-slate-100"><div className="h-full rounded bg-[#714b67]" style={{ width: `${max ? c.total / max * 100 : 0}%` }} /></div>
        </div>) : view === 'pivot' ? <table className="w-full bg-white text-left text-sm"><thead><tr><th className="p-3">Tháng</th><th>Số cơ hội</th><th>Dự báo</th></tr></thead><tbody>{visible.map((c) => <tr key={c.key} className="border-t"><td className="p-3">{c.label}</td><td>{c.opportunities.length}</td><td>{money(c.total)}</td></tr>)}</tbody></table> :
          <table className="w-full bg-white text-left text-sm"><thead><tr><th className="p-3">Cơ hội</th><th>Ngày đóng</th><th>Doanh thu</th><th>Xác suất</th></tr></thead><tbody>{all.map((l) => <tr key={l.id} className="border-t"><td className="p-3"><button onClick={() => open(l)} className="text-[#714b67]">{l.name}</button></td><td>{l.expectedClosing?.slice(0, 10) ?? 'Không'}</td><td>{money(l.expectedRevenue)}</td><td>{l.probability}%</td></tr>)}</tbody></table>}
        {!all.length && <p className="text-sm text-slate-500">Chưa có cơ hội phù hợp.</p>}
      </div>}
    {editor && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <form onSubmit={save} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-lg">
        <div className="flex justify-between"><h2 className="font-semibold">{editor.id ? 'Chi tiết cơ hội' : 'Cơ hội mới'}</h2><button type="button" onClick={() => setEditor(null)}><X className="h-4 w-4" /></button></div>
        {([['name', 'Tên cơ hội', 'text'], ['amount', 'Doanh thu dự kiến', 'number'], ['probability', 'Xác suất (%)', 'number'], ['closing', 'Ngày đóng dự kiến', 'date']] as const).map(([key, label, type]) =>
          <label key={key} className="block text-sm">{label}<input required={key === 'name'} type={type} min={type === 'number' ? 0 : undefined} max={key === 'probability' ? 100 : undefined} value={editor[key]} onChange={(e) => setEditor({ ...editor, [key]: e.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>)}
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button disabled={saving} className="rounded bg-[#714b67] px-4 py-2 text-white">Lưu</button>
      </form>
    </div>}
  </ProtectedShell>;
}
