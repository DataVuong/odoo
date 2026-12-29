'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { MrpWorkcenterDto } from '@erp/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫/giờ`;
}

export default function ManufacturingWorkcentersPage() {
  const [items, setItems] = useState<MrpWorkcenterDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(1);
  const [costPerHour, setCostPerHour] = useState(250000);
  const [efficiency, setEfficiency] = useState(100);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<MrpWorkcenterDto[]>(
        '/manufacturing/workcenters',
      );
      setItems(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được trạm làm việc.',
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
    if (!q) return items;
    return items.filter(
      (w) =>
        w.code.toLowerCase().includes(q) || w.name.toLowerCase().includes(q),
    );
  }, [items, search]);

  const handleCreate = async () => {
    if (!code.trim() || !name.trim()) {
      setErrorMsg('Vui lòng nhập Mã và Tên Trạm làm việc.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/manufacturing/workcenters', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          capacity: Number(capacity) || 1,
          costPerHour: Number(costPerHour) || 0,
          efficiency: Number(efficiency) || 100,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg(`Đã tạo Trạm làm việc ${name.trim()}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo trạm làm việc.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MrpWorkcenterDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã trạm',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      { accessorKey: 'name', header: 'Tên Trạm làm việc' },
      { accessorKey: 'capacity', header: 'Công suất' },
      {
        accessorKey: 'costPerHour',
        header: 'Chi phí giờ máy',
        cell: ({ row }) => formatMoney(row.original.costPerHour),
      },
      {
        accessorKey: 'efficiency',
        header: 'Hiệu suất',
        cell: ({ row }) => `${row.original.efficiency}%`,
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
                    label: 'Trạm làm việc',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo mới' },
                ]
              : [{ label: 'Trạm làm việc (Work Centers)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setCode('');
            setName('');
            setCapacity(1);
            setCostPerHour(250000);
            setEfficiency(100);
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={creating ? [] : ['list']}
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
            title="Tạo Trạm làm việc mới"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu Trạm làm việc',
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
                    Mã trạm *
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="VD: WC-CNC-01"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tên trạm *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Trạm Gia công CNC"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Công suất
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Chi phí/giờ (₫)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={costPerHour}
                    onChange={(e) => setCostPerHour(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Hiệu suất (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={efficiency}
                    onChange={(e) => setEfficiency(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải trạm làm việc...
              </div>
            ) : (
              <DataListView data={filtered} columns={columns} />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
