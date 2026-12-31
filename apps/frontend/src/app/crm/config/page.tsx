'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  CrmAssigneeDto,
  CrmLostReasonDto,
  CrmTeamDto,
} from '@erp/shared';
import { Copy, Download, Plus, Settings, Sheet, Trash2, X } from 'lucide-react';
import { TeamDetail } from './team-detail';
import { ActivityTypesConfig } from './activity-types';
import { ControlPanel, type ErpViewMode } from '@/components/views/control-panel';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

function CrmConfigContent() {
  const section = useSearchParams().get('section') ?? 'teams';
  const [teams, setTeams] = useState<CrmTeamDto[]>([]);
  const [reasons, setReasons] = useState<CrmLostReasonDto[]>([]);
  const [teamName, setTeamName] = useState('');
  const [people, setPeople] = useState<CrmAssigneeDto[]>([]);
  const [leader, setLeader] = useState('');
  const [creating, setCreating] = useState(false);
  const [selected, select] = useState('');
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ErpViewMode>('list');
  const [reasonName, setReasonName] = useState('');
  const [creatingReason, setCreatingReason] = useState(false);
  const [selectedReasonIds, setSelectedReasonIds] = useState<string[]>([]);
  const [reasonActionOpen, setReasonActionOpen] = useState(false);
  const [editingReason, setEditingReason] = useState<CrmLostReasonDto | null>(null);
  const [editReasonName, setEditReasonName] = useState('');
  const [reasonNotice, setReasonNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [t, r, users] = await Promise.all([
        apiFetch<CrmTeamDto[]>('/crm/teams'),
        apiFetch<CrmLostReasonDto[]>('/crm/lost-reasons'),
        section === 'teams' ? apiFetch<CrmAssigneeDto[]>('/crm/team-members') : [],
      ]);
      setPeople(users);
      setTeams(t);
      setReasons(r);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được cấu hình CRM.');
    }
  }, [section]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
    setError(null);
    setReasonNotice(null);
    try {
      await apiFetch('/crm/lost-reasons', {
        method: 'POST',
        body: JSON.stringify({ name: reasonName.trim() }),
      });
      setReasonName('');
      setCreatingReason(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thêm được lý do.');
    }
  };

  const selectedReasons = reasons.filter((r) => selectedReasonIds.includes(r.id));

  const exportSelectedReasons = () => {
    const csv = ['"Mô tả"', ...selectedReasons.map((r) => `"${r.name.replace(/"/g, '""')}"`)].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ly-do-khong-dat.csv';
    a.click();
    URL.revokeObjectURL(url);
    setReasonActionOpen(false);
  };

  const sendReasonsToSheet = async () => {
    setReasonActionOpen(false);
    setSaving(true);
    setError(null);
    try {
      const cells: Record<string, string> = { A1: 'Mô tả' };
      selectedReasons.forEach((r, idx) => {
        cells[`A${idx + 2}`] = r.name.replace(/^=/, "'=");
      });
      await apiFetch('/spreadsheet/workbooks', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Lý do không đạt',
          sheets: [{ name: 'Lý do không đạt', rows: Math.max(5, selectedReasons.length + 1), cols: 2, cells }],
        }),
      });
      setReasonNotice('Đã chèn vào bảng tính "Lý do không đạt".');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không chèn được vào bảng tính.');
    } finally {
      setSaving(false);
    }
  };

  const duplicateSelectedReasons = async () => {
    setReasonActionOpen(false);
    setSaving(true);
    setError(null);
    try {
      const usedNames = new Set(reasons.map((r) => r.name.trim().toLowerCase()));
      for (const r of selectedReasons) {
        let candidate = `${r.name} (Bản sao)`;
        let seq = 2;
        while (usedNames.has(candidate.toLowerCase())) {
          candidate = `${r.name} (Bản sao ${seq})`;
          seq += 1;
        }
        usedNames.add(candidate.toLowerCase());
        await apiFetch('/crm/lost-reasons', {
          method: 'POST',
          body: JSON.stringify({ name: candidate }),
        });
      }
      setSelectedReasonIds([]);
      await loadAll();
      setReasonNotice(`Đã nhân bản ${selectedReasons.length} lý do.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không nhân bản được lý do.');
    } finally {
      setSaving(false);
    }
  };

  const toggleReasonSelect = (id: string) => {
    setSelectedReasonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const saveEditReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReason || !editReasonName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/crm/lost-reasons/${editingReason.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editReasonName.trim() }),
      });
      setEditingReason(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không cập nhật được lý do.');
    } finally {
      setSaving(false);
    }
  };

  const deleteReason = async (id: string) => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/crm/lost-reasons/${id}`, { method: 'DELETE' });
      setEditingReason(null);
      setSelectedReasonIds((prev) => prev.filter((x) => x !== id));
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xóa được lý do.');
    } finally {
      setSaving(false);
    }
  };

  const deleteSelectedReasons = async () => {
    if (!selectedReasonIds.length) return;
    if (!window.confirm(`Xóa ${selectedReasonIds.length} lý do không đạt đã chọn?`)) return;
    setSaving(true);
    setError(null);
    try {
      await Promise.all(
        selectedReasonIds.map((id) =>
          apiFetch(`/crm/lost-reasons/${id}`, { method: 'DELETE' }),
        ),
      );
      setSelectedReasonIds([]);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xóa được các lý do đã chọn.');
    } finally {
      setSaving(false);
    }
  };

  if (section === 'activity-types') {
    return (
      <ProtectedShell>
        <ActivityTypesConfig />
      </ProtectedShell>
    );
  }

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
      {/* Top control bar matching Odoo Lost Reasons */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCreatingReason(true);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5e3d56]"
          >
            <Plus className="h-3.5 w-3.5" /> Mới
          </button>
          <h1 className="text-sm font-semibold text-slate-900">
            Lý do không đạt
          </h1>
        </div>

        {/* Center bulk action bar when rows selected */}
        {selectedReasonIds.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#714b67]/40 bg-[#714b67]/10 px-2.5 py-1 text-xs font-semibold text-[#714b67]">
              {selectedReasonIds.length} đã chọn
              <button
                type="button"
                aria-label="Bỏ chọn"
                onClick={() => {
                  setSelectedReasonIds([]);
                  setReasonActionOpen(false);
                }}
                className="hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>

            <div
              className="relative"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setReasonActionOpen(false);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setReasonActionOpen(false);
                }
              }}
            >
              <button
                type="button"
                aria-expanded={reasonActionOpen}
                onClick={() => setReasonActionOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-3.5 w-3.5" /> Tác vụ
              </button>
              {reasonActionOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white p-1 text-xs text-slate-700 shadow-lg">
                  <button
                    type="button"
                    onClick={exportSelectedReasons}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-500" /> Xuất
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void sendReasonsToSheet()}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-slate-100"
                  >
                    <Sheet className="h-3.5 w-3.5 text-slate-500" /> Chèn vào bảng tính
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void duplicateSelectedReasons()}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-slate-100"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-500" /> Nhân bản
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setReasonActionOpen(false);
                      void deleteSelectedReasons();
                    }}
                    className="mt-0.5 flex w-full items-center gap-2 rounded border-t border-slate-100 px-3 py-2 text-left text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <span className="text-xs font-medium text-slate-500">
          {reasons.length ? `1-${reasons.length} / ${reasons.length}` : '0 / 0'}
        </span>
      </div>

      {error && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700 sm:px-6">
          {error}
        </div>
      )}
      {reasonNotice && (
        <div className="flex w-full items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700 sm:px-6">
          <span>{reasonNotice}</span>
          <button type="button" onClick={() => setReasonNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {creatingReason && (
        <form
          onSubmit={(e) => void addReason(e)}
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-6"
        >
          <input
            autoFocus
            required
            placeholder="Nhập mô tả lý do không đạt..."
            value={reasonName}
            onChange={(e) => setReasonName(e.target.value)}
            className="min-w-[220px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={!reasonName.trim()}
            className="rounded-md bg-[#714b67] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
          >
            Lưu
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingReason(false);
              setReasonName('');
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Hủy
          </button>
        </form>
      )}

      <div className="overflow-x-auto bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="w-10 px-4 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  checked={
                    reasons.length > 0 &&
                    selectedReasonIds.length === reasons.length
                  }
                  onChange={(e) =>
                    setSelectedReasonIds(
                      e.target.checked ? reasons.map((r) => r.id) : [],
                    )
                  }
                  className="rounded border-slate-300"
                />
              </th>
              <th className="px-2 py-2.5">Mô tả</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {reasons.length === 0 ? (
              <tr>
                <td
                  colSpan={2}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  Chưa có lý do không đạt nào. Bấm &quot;Mới&quot; để thêm.
                </td>
              </tr>
            ) : (
              reasons.map((r) => {
                const checked = selectedReasonIds.includes(r.id);
                return (
                  <tr
                    key={r.id}
                    onClick={() => {
                      setEditingReason(r);
                      setEditReasonName(r.name);
                    }}
                    className={`cursor-pointer transition ${
                      checked ? 'bg-[#714b67]/5' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td
                      className="w-10 px-4 py-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleReasonSelect(r.id)}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="px-2 py-2.5 font-medium text-slate-800">
                      {r.name}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editingReason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => void saveEditReason(e)}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Chỉnh sửa lý do không đạt
              </h3>
              <button
                type="button"
                onClick={() => setEditingReason(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên lý do *
              </label>
              <input
                autoFocus
                required
                value={editReasonName}
                onChange={(e) => setEditReasonName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  if (window.confirm(`Xóa lý do "${editingReason.name}"?`)) {
                    void deleteReason(editingReason.id);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingReason(null)}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </ProtectedShell>
  );
}

export default function CrmConfigPage() {
  return <Suspense fallback={null}><CrmConfigContent /></Suspense>;
}
