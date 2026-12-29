'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  MaintenanceEquipmentDto,
  MaintenanceRequestDto,
  MaintenanceStage,
  MaintenanceStatsDto,
} from '@erp/shared';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Wrench,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  KanbanBoardView,
  type ErpViewMode,
  type KanbanColumn,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const MAINT_STAGES: Array<{
  id: MaintenanceStage;
  title: string;
  accent: 'rose' | 'amber' | 'emerald' | 'slate';
}> = [
  { id: 'new', title: 'Yêu cầu mới', accent: 'rose' },
  { id: 'in_progress', title: 'Đang sửa chữa', accent: 'amber' },
  { id: 'repaired', title: 'Đã sửa xong', accent: 'emerald' },
  { id: 'scrap', title: 'Thanh lý / Hỏng', accent: 'slate' },
];

export default function MaintenancePage() {
  const [requests, setRequests] = useState<MaintenanceRequestDto[]>([]);
  const [equipments, setEquipments] = useState<MaintenanceEquipmentDto[]>([]);
  const [stats, setStats] = useState<MaintenanceStatsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('kanban');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [requestType, setRequestType] = useState<'preventive' | 'corrective'>(
    'corrective',
  );
  const [priority, setPriority] = useState(2);
  const [durationHours, setDurationHours] = useState(2);
  const [description, setDescription] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [reqList, eqList, st] = await Promise.all([
        apiFetch<MaintenanceRequestDto[]>('/maintenance/requests'),
        apiFetch<MaintenanceEquipmentDto[]>('/maintenance/equipments').catch(
          () => [],
        ),
        apiFetch<MaintenanceStatsDto>('/maintenance/stats').catch(() => null),
      ]);
      setRequests(reqList);
      setEquipments(eqList);
      setStats(st);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được phiếu bảo dưỡng.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        (r.equipmentName || '').toLowerCase().includes(q),
    );
  }, [requests, search]);

  const kanbanColumns: KanbanColumn<MaintenanceRequestDto>[] = useMemo(
    () =>
      MAINT_STAGES.map((s) => ({
        id: s.id,
        title: s.title,
        accentColor: s.accent,
        items: filtered.filter((r) => r.stage === s.id),
      })),
    [filtered],
  );

  const handleMove = async (id: string, toStage: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/maintenance/requests/${id}/move-stage`, {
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

  const handleSchedulePreventive = async () => {
    setSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await apiFetch<{ createdCount: number }>(
        '/maintenance/schedule-preventive',
        { method: 'POST' },
      );
      await loadAll();
      setNoticeMsg(
        res.createdCount > 0
          ? `Đã tự động sinh ${res.createdCount} phiếu bảo dưỡng phòng ngừa cho các thiết bị đến hạn!`
          : 'Hiện chưa có thiết bị nào đến hạn bảo dưỡng định kỳ mới.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Lỗi khi lập lịch định kỳ.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!title.trim() || !equipmentId) {
      setErrorMsg('Vui lòng nhập Tiêu đề sự cố và chọn Thiết bị.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/maintenance/requests', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          equipmentId,
          requestType,
          priority: Number(priority),
          durationHours: Number(durationHours) || 1,
          description: description.trim() || null,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg('Đã tạo phiếu yêu cầu bảo dưỡng mới.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không thể tạo phiếu bảo dưỡng.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MaintenanceRequestDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã phiếu',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      { accessorKey: 'title', header: 'Nội dung bảo dưỡng' },
      {
        accessorKey: 'equipmentName',
        header: 'Thiết bị',
        cell: ({ row }) => row.original.equipmentName || '—',
      },
      {
        accessorKey: 'requestType',
        header: 'Loại',
        cell: ({ row }) =>
          row.original.requestType === 'preventive'
            ? 'Phòng ngừa (Định kỳ)'
            : 'Sửa chữa đột xuất',
      },
      {
        accessorKey: 'durationHours',
        header: 'Thời gian (giờ)',
      },
      {
        accessorKey: 'stage',
        header: 'Trạng thái',
        cell: ({ row }) =>
          MAINT_STAGES.find((s) => s.id === row.original.stage)?.title ||
          row.original.stage,
      },
    ],
    [],
  );

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  {
                    label: 'Bảo dưỡng thiết bị',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo phiếu mới' },
                ]
              : [{ label: 'Bảo dưỡng & Sửa chữa (Maintenance)' }]
          }
          newLabel="Báo hỏng / Tạo phiếu"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setTitle('');
            setEquipmentId(equipments[0]?.id || '');
            setRequestType('corrective');
            setPriority(2);
            setDurationHours(2);
            setDescription('');
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={creating ? [] : ['kanban', 'list']}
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

        {creating ? (
          <FormViewShell
            title="Tạo Phiếu bảo dưỡng / Báo hỏng thiết bị"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Tạo phiếu',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleCreate(),
              },
              { label: 'Hủy', onClick: () => setCreating(false) },
            ]}
            leftFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tiêu đề yêu cầu *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Kiểm tra cảm biến áp suất đầu khí nén"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Thiết bị / Máy móc *
                  </label>
                  <select
                    value={equipmentId}
                    onChange={(e) => setEquipmentId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {equipments.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.code} — {eq.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Phân loại
                  </label>
                  <select
                    value={requestType}
                    onChange={(e) =>
                      setRequestType(
                        e.target.value as 'preventive' | 'corrective',
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="corrective">Sửa chữa đột xuất</option>
                    <option value="preventive">Bảo dưỡng phòng ngừa</option>
                  </select>
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Ưu tiên (1-3)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3}
                      value={priority}
                      onChange={(e) => setPriority(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Thời lượng dự kiến (giờ)
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={durationHours}
                      onChange={(e) => setDurationHours(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Mô tả chi tiết
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
          />
        ) : (
          <div className="space-y-4 p-4 sm:p-6">
            {/* MTBF / MTTR KPI Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Activity className="h-3.5 w-3.5 text-emerald-600" /> MTBF
                    (TB giữa lỗi)
                  </div>
                  <div className="mt-1 text-xl font-bold text-slate-900">
                    {stats?.mtbfHours ?? 0} giờ
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-amber-600" /> MTTR (TB
                    thời gian sửa)
                  </div>
                  <div className="mt-1 text-xl font-bold text-slate-900">
                    {stats?.mttrHours ?? 0} giờ
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Wrench className="h-3.5 w-3.5 text-[#714b67]" /> Thiết bị
                    quản lý
                  </div>
                  <div className="mt-1 text-xl font-bold text-slate-900">
                    {stats?.totalEquipments ?? equipments.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                  <div className="text-xs text-slate-500">Phiếu đang mở</div>
                  <div className="mt-1 text-xl font-bold text-rose-600">
                    {stats?.openRequests ?? 0}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSchedulePreventive()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#714b67] px-4 py-2.5 text-xs font-semibold text-white shadow hover:bg-[#5e3d56] disabled:opacity-50"
              >
                <CalendarClock className="h-4 w-4" /> Quét & Lập lịch định kỳ
              </button>
            </div>

            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải phiếu bảo dưỡng...
              </div>
            ) : viewMode === 'kanban' ? (
              <KanbanBoardView
                columns={kanbanColumns}
                onMoveCard={(id, toCol) => void handleMove(id, toCol)}
                renderCard={(item) => (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#714b67]">
                        {item.code}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          item.requestType === 'preventive'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {item.requestType === 'preventive'
                          ? 'Định kỳ'
                          : 'Đột xuất'}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.equipmentName || '—'} · {item.durationHours}h
                    </div>
                  </div>
                )}
              />
            ) : (
              <DataListView data={filtered} columns={columns} />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
