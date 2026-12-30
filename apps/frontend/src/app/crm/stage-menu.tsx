'use client';

import React, { useState } from 'react';
import { Settings, X } from 'lucide-react';
import type { CrmAssigneeDto, CrmStageDto, CrmTeamDto } from '@erp/shared';
import { apiFetch, ApiError } from '@/lib/api-client';

export function StageMenu({ stage, teams, assignees = [], fold, reload }: {
  stage: CrmStageDto; teams: CrmTeamDto[]; assignees?: CrmAssigneeDto[]; fold: () => void; reload: () => Promise<void>;
}) {
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<'edit' | 'automation' | 'delete' | null>(null);
  const [name, setName] = useState(stage.name);
  const [won, setWon] = useState(stage.isWon);
  const [guidance, setGuidance] = useState(stage.guidance ?? '');
  const [teamIds, setTeamIds] = useState(stage.teamIds ?? []);
  const [assignee, setAssignee] = useState(stage.automation?.assigneeId ?? '');
  const [activity, setActivity] = useState(stage.automation?.activitySummary ?? '');
  const [days, setDays] = useState(stage.automation?.activityDays ?? 0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const show = (kind: 'edit' | 'automation' | 'delete') => {
    setName(stage.name); setWon(stage.isWon); setGuidance(stage.guidance ?? '');
    setTeamIds(stage.teamIds ?? []); setAssignee(stage.automation?.assigneeId ?? '');
    setActivity(stage.automation?.activitySummary ?? ''); setDays(stage.automation?.activityDays ?? 0);
    setError(''); setMenu(false); setDialog(kind);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await apiFetch(`/crm/stages/${stage.id}`, dialog === 'delete' ? { method: 'DELETE' } : {
        method: 'PATCH',
        body: JSON.stringify(dialog === 'edit' ? { name: name.trim(), isWon: won, guidance: guidance.trim() || null, teamIds } : {
          automation: { ...(assignee.trim() ? { assigneeId: assignee.trim() } : {}), ...(activity.trim() ? { activitySummary: activity.trim(), activityDays: days } : {}) },
        }),
      });
      setDialog(null); await reload();
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Không lưu được giai đoạn.'); }
    finally { setBusy(false); }
  };
  return <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}>
    <button type="button" title="Cài đặt giai đoạn" aria-expanded={menu} onClick={() => setMenu(!menu)} className="rounded p-1 text-slate-500 hover:bg-white">
      <Settings className="h-4 w-4" />
    </button>
    {menu && <div className="absolute right-0 top-full z-30 mt-1 w-40 rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-lg">
      <button onClick={() => { setMenu(false); fold(); }} className="block w-full rounded px-3 py-2 text-left hover:bg-slate-100">Thu gọn</button>
      <button onClick={() => show('edit')} className="block w-full rounded px-3 py-2 text-left hover:bg-slate-100">Chỉnh sửa</button>
      <button onClick={() => show('automation')} className="block w-full rounded px-3 py-2 text-left hover:bg-slate-100">Automations</button>
      <button onClick={() => show('delete')} className="block w-full rounded px-3 py-2 text-left text-rose-600 hover:bg-rose-50">Xóa</button>
    </div>}
    {dialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={save} role="dialog" aria-modal="true" className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <div className="flex justify-between"><h2 className="font-semibold">{dialog === 'edit' ? 'Chỉnh sửa giai đoạn' : dialog === 'automation' ? 'Tự động hóa giai đoạn' : 'Xóa giai đoạn'}</h2>
          <button type="button" onClick={() => setDialog(null)}><X className="h-4 w-4" /></button></div>
        {dialog === 'edit' && <>
          <label className="block text-sm">Tên<input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={won} onChange={(e) => setWon(e.target.checked)} /> Giai đoạn thắng</label>
          <label className="block text-sm">Hướng dẫn<textarea value={guidance} onChange={(e) => setGuidance(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
          <fieldset className="text-sm"><legend>Bộ phận phụ trách (để trống cho tất cả)</legend>
            {teams.map((t) => <label key={t.id} className="flex gap-2"><input type="checkbox" checked={teamIds.includes(t.id)} onChange={(e) => setTeamIds(e.target.checked ? [...teamIds, t.id] : teamIds.filter((id) => id !== t.id))} />{t.name}</label>)}
          </fieldset>
        </>}
        {dialog === 'automation' && <>
          <p className="text-sm text-slate-500">Khi cơ hội chuyển vào {stage.name}.</p>
          <label className="block text-sm">Nhân viên phụ trách
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="mt-1 w-full rounded border bg-white p-2">
              <option value="">-- Không đổi --</option>
              {assignees.map((u) => <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>)}
            </select>
          </label>
          <label className="block text-sm">Tên hoạt động nhắc<input value={activity} onChange={(e) => setActivity(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
          <label className="block text-sm">Nhắc sau số ngày<input type="number" min={0} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} className="mt-1 w-full rounded border p-2" /></label>
        </>}
        {dialog === 'delete' && <p className="text-sm">Xóa giai đoạn “{stage.name}”? Giai đoạn còn cơ hội sẽ không được xóa.</p>}
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex gap-2"><button disabled={busy} className="rounded bg-[#714b67] px-3 py-2 text-sm text-white">{dialog === 'delete' ? 'Xóa' : 'Lưu'}</button>
          <button type="button" onClick={() => setDialog(null)} className="rounded border px-3 py-2 text-sm">Hủy</button></div>
      </form>
    </div>}
  </div>;
}
