'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  CrmLostReasonDto,
  CrmStageDto,
  CrmTeamDto,
} from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function CrmConfigPage() {
  const [stages, setStages] = useState<CrmStageDto[]>([]);
  const [teams, setTeams] = useState<CrmTeamDto[]>([]);
  const [reasons, setReasons] = useState<CrmLostReasonDto[]>([]);
  const [stageName, setStageName] = useState('');
  const [stageProb, setStageProb] = useState('50');
  const [teamName, setTeamName] = useState('');
  const [reasonName, setReasonName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [s, t, r] = await Promise.all([
        apiFetch<CrmStageDto[]>('/crm/stages'),
        apiFetch<CrmTeamDto[]>('/crm/teams'),
        apiFetch<CrmLostReasonDto[]>('/crm/lost-reasons'),
      ]);
      setStages(s);
      setTeams(t);
      setReasons(r);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được cấu hình CRM.');
    }
  }, []);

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
    if (!teamName.trim()) return;
    await apiFetch('/crm/teams', {
      method: 'POST',
      body: JSON.stringify({ name: teamName.trim() }),
    });
    setTeamName('');
    await loadAll();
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

  return (
    <ProtectedShell>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <h1 className="text-lg font-bold text-slate-900">
          Cấu hình CRM (Giai đoạn, Đội ngũ & Lý do thua)
        </h1>
        {error && (
          <div className="mt-3 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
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
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">Đội ngũ bán hàng</h2>
            <form onSubmit={(e) => void addTeam(e)} className="mb-3 flex gap-1.5">
              <input
                placeholder="Tên đội ngũ"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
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
              {teams.map((t) => (
                <li
                  key={t.id}
                  className="rounded border border-slate-100 px-2.5 py-1.5"
                >
                  {t.name}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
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
          </div>
        </div>
      </div>
    </ProtectedShell>
  );
}
