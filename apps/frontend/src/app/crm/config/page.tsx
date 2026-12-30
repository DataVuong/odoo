'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  CrmLostReasonDto,
  CrmStageDto,
  CrmTeamDto,
} from '@erp/shared';
import { TeamDetail } from './team-detail';
import { ControlPanel, type ErpViewMode } from '@/components/views/control-panel';
import type { CrmAssigneeDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

function CrmConfigContent() {
  const section = useSearchParams().get('section') ?? 'teams';
  const [stages, setStages] = useState<CrmStageDto[]>([]);
  const [teams, setTeams] = useState<CrmTeamDto[]>([]);
  const [reasons, setReasons] = useState<CrmLostReasonDto[]>([]);
  const [stageName, setStageName] = useState('');
  const [stageProb, setStageProb] = useState('50');
  const [teamName, setTeamName] = useState('');
  const [people, setPeople] = useState<CrmAssigneeDto[]>([]);
  const [leader, setLeader] = useState('');
  const [creating, setCreating] = useState(false);
  const [selected, select] = useState('');
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ErpViewMode>('list');
  const [reasonName, setReasonName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [s, t, r, users] = await Promise.all([
        apiFetch<CrmStageDto[]>('/crm/stages'),
        apiFetch<CrmTeamDto[]>('/crm/teams'),
        apiFetch<CrmLostReasonDto[]>('/crm/lost-reasons'),
        section === 'teams' ? apiFetch<CrmAssigneeDto[]>('/crm/team-members') : [],
      ]);
      setPeople(users);
      setStages(s);
      setTeams(t);
      setReasons(r);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được cấu hình CRM.');
    }
  }, [section]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageName.trim()) return;
    await apiFetch('/crm/stages', {
      method: 'POST',
      body: JSON.stringify({
        name: stageName.trim(),
        sequence: (stages.length + 1) * 10,
        defaultProbability: Number(stageProb || 10),
        isWon: false,
      }),
    });
    setStageName('');
    await loadAll();
  };

  const addTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const team = await apiFetch<CrmTeamDto>('/crm/teams', {
        method: 'POST',
        body: JSON.stringify({ name: teamName.trim(), leaderId: leader || null }),
      });
      setTeams(current => [...current, team]);
      select(team.id);
      setCreating(false);
      setQuery('');
      setTeamName('');
      setLeader('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tạo được bộ phận.');
    } finally {
      setSaving(false);
    }
  };

  const addReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonName.trim()) return;
    await apiFetch('/crm/lost-reasons', {
      method: 'POST',
      body: JSON.stringify({ name: reasonName.trim() }),
    });
    setReasonName('');
    await loadAll();
  };

  if (section === 'teams') {
    const users = new Map(people.map(user => [user.id, user]));
    const rows = teams.map(team => ({ ...team, head: users.get(team.leaderId ?? '') }))
      .filter(({ name, head, emailAlias }) => [name, head?.fullName, head?.email, emailAlias]
        .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
    const current = teams.find(t => t.id === selected);
    if (current) return <ProtectedShell>
      <TeamDetail key={current.id} team={current} people={people}
        back={() => select('')} create={() => { select(''); setCreating(true); }}
        saved={updated => setTeams(list => list.map(t => t.id === updated.id ? updated : t))} />
    </ProtectedShell>;
    return (
      <ProtectedShell>
        <ControlPanel breadcrumbs={[{ label: 'Bộ phận phụ trách' }]}
          onNew={() => setCreating(true)} searchQuery={query} onSearchChange={setQuery}
          viewMode={view} onViewModeChange={setView} enabledViews={['list', 'kanban']}
          extraActions={<span className="text-sm text-slate-600">{rows.length} / {teams.length}</span>} />
        {error && <p role="alert" className="p-3 text-sm text-rose-700">{error}</p>}
        {creating && (
          <form onSubmit={addTeam} className="flex flex-wrap gap-2 border-b bg-white p-3 text-sm">
            <input autoFocus required aria-label="Tên bộ phận" placeholder="Tên bộ phận"
              className="min-w-0 flex-1 rounded border px-3 py-2" value={teamName}
              onChange={e => setTeamName(e.target.value)} />
            <select aria-label="Trưởng nhóm" className="max-w-full rounded border px-3 py-2"
              value={leader} onChange={e => setLeader(e.target.value)}>
              <option value="">Chọn trưởng nhóm</option>
              {people.map(u => <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>)}
            </select>
            <button disabled={saving || !teamName.trim()} className="rounded bg-[#714b67] px-4 py-2 text-white disabled:opacity-50">Lưu</button>
            <button type="button" disabled={saving} className="rounded border px-4 py-2"
              onClick={() => { setCreating(false); setTeamName(''); setLeader(''); }}>Hủy</button>
          </form>
        )}
        {view === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap bg-white text-left text-sm">
              <thead className="border-b bg-slate-50 text-slate-600">
                <tr><th className="px-5 py-3">Bộ phận phụ trách</th><th className="px-5 py-3">Bí danh email</th><th className="px-5 py-3">Trưởng nhóm</th></tr>
              </thead>
              <tbody>{rows.map(team => (
                <tr key={team.id} onClick={() => select(team.id)} className="cursor-pointer border-b hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium"><button onClick={() => select(team.id)}>{team.name}</button></td>
                  <td className="px-5 py-3">{team.emailAlias || '–'}</td>
                  <td className="px-5 py-3">{team.head?.fullName || 'Chưa phân công'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map(team => <button onClick={() => select(team.id)} key={team.id} className="break-words rounded-md border bg-white p-4 text-left text-sm hover:border-teal-600">
              <h2 className="mb-2 font-semibold">{team.name}</h2>
              <p>{team.head?.fullName || 'Chưa phân công'}</p>
              <p className="text-slate-500">{team.head?.email}</p>
            </button>)}
          </div>
        )}
        {!rows.length && !error && <p className="p-6 text-center text-sm text-slate-500">{query ? 'Không tìm thấy bộ phận.' : 'Chưa có bộ phận.'}</p>}
      </ProtectedShell>
    );
  }

  return (
    <ProtectedShell>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <h1 className="text-lg font-bold text-slate-900">
          {section === 'stages' ? 'Giai đoạn' : 'Lý do thua'}
        </h1>
        {error && (
          <div className="mt-3 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        <div className="mt-4 grid gap-4">
          {(!section || section === 'stages') && <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">Giai đoạn Pipeline</h2>
            <form onSubmit={(e) => void addStage(e)} className="mb-3 flex gap-1.5">
              <input
                placeholder="Tên giai đoạn"
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={stageProb}
                onChange={(e) => setStageProb(e.target.value)}
                className="w-14 rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-[#714b67] px-2.5 py-1 text-xs font-semibold text-white"
              >
                Thêm
              </button>
            </form>
            <ul className="space-y-1.5 text-xs">
              {stages.map((s) => (
                <li
                  key={s.id}
                  className="flex justify-between rounded border border-slate-100 px-2.5 py-1.5"
                >
                  <span>{s.name}</span>
                  <span className="font-semibold text-[#714b67]">
                    {s.defaultProbability}%
                  </span>
                </li>
              ))}
            </ul>
          </div>}


          {(!section || section === 'reasons') && <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">Lý do thua</h2>
            <form onSubmit={(e) => void addReason(e)} className="mb-3 flex gap-1.5">
              <input
                placeholder="Lý do mới"
                value={reasonName}
                onChange={(e) => setReasonName(e.target.value)}
                className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-[#714b67] px-2.5 py-1 text-xs font-semibold text-white"
              >
                Thêm
              </button>
            </form>
            <ul className="space-y-1.5 text-xs">
              {reasons.map((r) => (
                <li
                  key={r.id}
                  className="rounded border border-slate-100 px-2.5 py-1.5"
                >
                  {r.name}
                </li>
              ))}
            </ul>
          </div>}
        </div>
      </div>
    </ProtectedShell>
  );
}

export default function CrmConfigPage() {
  return <Suspense fallback={null}><CrmConfigContent /></Suspense>;
}
