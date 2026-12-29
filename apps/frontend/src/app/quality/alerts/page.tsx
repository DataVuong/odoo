'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { QualityAlertDto, QualityAlertStage } from '@erp/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  FormViewShell,
  KanbanBoardView,
  type ErpViewMode,
  type KanbanColumn,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const ALERT_STAGES: Array<{
  id: QualityAlertStage;
  title: string;
  accent: 'rose' | 'amber' | 'sky' | 'emerald';
}> = [
  { id: 'new', title: 'Cảnh báo mới', accent: 'rose' },
  { id: 'in_progress', title: 'Đang xử lý', accent: 'amber' },
  { id: 'root_cause', title: 'Phân tích nguyên nhân', accent: 'sky' },
  { id: 'solved', title: 'Đã khắc phục', accent: 'emerald' },
];

export default function QualityAlertsPage() {
  const [alerts, setAlerts] = useState<QualityAlertDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('kanban');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rootCause, setRootCause] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [stage, setStage] = useState<QualityAlertStage>('new');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<QualityAlertDto[]>('/quality/alerts');
      setAlerts(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được cảnh báo chất lượng.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selected = useMemo(
    () => alerts.find((a) => a.id === selectedId) || null,
    [alerts, selectedId],
  );

  useEffect(() => {
    if (!selected) return;
    setRootCause(selected.rootCause || '');
    setCorrectiveAction(selected.correctiveAction || '');
    setStage(selected.stage);
  }, [selected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return alerts;
    return alerts.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        (a.productName || '').toLowerCase().includes(q),
    );
  }, [alerts, search]);

  const columns: KanbanColumn<QualityAlertDto>[] = useMemo(
    () =>
      ALERT_STAGES.map((st) => ({
        id: st.id,
        title: st.title,
        accentColor: st.accent,
        items: filtered.filter((a) => a.stage === st.id),
      })),
    [filtered],
  );

  const handleMove = async (id: string, toStage: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/quality/alerts/${id}/move-stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: toStage }),
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể chuyển giai đoạn.',
      );
    }
  };

  const handleSaveDetail = async () => {
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/quality/alerts/${selected.id}/move-stage`, {
        method: 'POST',
        body: JSON.stringify({
          stage,
          rootCause: rootCause.trim() || null,
          correctiveAction: correctiveAction.trim() || null,
        }),
      });
      await loadAll();
      setNoticeMsg(`Đã cập nhật cảnh báo ${selected.code}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể lưu cảnh báo.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            selected
              ? [
                  {
                    label: 'Cảnh báo chất lượng',
                    onClick: () => setSelectedId(null),
                  },
                  { label: selected.code },
                ]
              : [{ label: 'Cảnh báo chất lượng (Quality Alerts)' }]
          }
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={selected ? [] : ['kanban']}
        />

        {errorMsg && (
          <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}
        {noticeMsg && (
          <div className="w-full border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 sm:px-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{noticeMsg}</span>
            </div>
          </div>
        )}

        {selected ? (
          <FormViewShell
            title={`${selected.code} — ${selected.title}`}
            subtitle={`Sản phẩm: ${selected.productName || '—'}`}
            statuses={ALERT_STAGES.map((s) => ({ id: s.id, label: s.title }))}
            activeStatus={stage}
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu phân tích & Hành động',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleSaveDetail(),
              },
              { label: 'Quay lại', onClick: () => setSelectedId(null) },
            ]}
            leftFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giai đoạn xử lý
                  </label>
                  <select
                    value={stage}
                    onChange={(e) =>
                      setStage(e.target.value as QualityAlertStage)
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {ALERT_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Nguyên nhân gốc rễ (Root Cause)
                  </label>
                  <textarea
                    rows={3}
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Hành động khắc phục & phòng ngừa (CAPA)
                </label>
                <textarea
                  rows={5}
                  value={correctiveAction}
                  onChange={(e) => setCorrectiveAction(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            }
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải cảnh báo chất lượng...
              </div>
            ) : (
              <KanbanBoardView
                columns={columns}
                onMoveCard={(id, toCol) => void handleMove(id, toCol)}
                onCardClick={(item) => setSelectedId(item.id)}
                renderCard={(item) => (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
                      <span>{item.code}</span>
                      <span>Ưu tiên {item.priority}/3</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.productName || '—'}
                    </div>
                  </div>
                )}
              />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
