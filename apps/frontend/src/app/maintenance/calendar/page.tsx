'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { MaintenanceRequestDto } from '@erp/shared';
import { AlertTriangle } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  CalendarView,
  ControlPanel,
  type CalendarEventItem,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function MaintenanceCalendarPage() {
  const [requests, setRequests] = useState<MaintenanceRequestDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('calendar');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<MaintenanceRequestDto[]>(
        '/maintenance/requests',
      );
      setRequests(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được lịch bảo dưỡng.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const events: CalendarEventItem[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .filter(
        (r) =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          (r.equipmentName || '').toLowerCase().includes(q),
      )
      .map((r) => ({
        id: r.id,
        title: `[${r.code}] ${r.title}${r.equipmentName ? ` (${r.equipmentName})` : ''}`,
        date: r.scheduledDate,
        colorClass:
          r.stage === 'repaired'
            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
            : r.requestType === 'preventive'
              ? 'bg-sky-100 text-sky-800 border-sky-200'
              : 'bg-rose-100 text-rose-800 border-rose-200',
      }));
  }, [requests, search]);

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={[{ label: 'Lịch bảo dưỡng thiết bị' }]}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={['calendar']}
        />

        {errorMsg && (
          <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6">
          <div className="mb-3 flex flex-wrap gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Bảo dưỡng
              định kỳ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Sửa chữa
              đột xuất
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Đã
              hoàn tất
            </span>
          </div>
          {loading ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Đang tải lịch bảo dưỡng...
            </div>
          ) : (
            <CalendarView events={events} />
          )}
        </div>
      </div>
    </ProtectedShell>
  );
}
