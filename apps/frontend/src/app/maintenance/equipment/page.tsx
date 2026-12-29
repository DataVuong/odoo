'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { MaintenanceEquipmentDto, MrpWorkcenterDto } from '@erp/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
}

export default function MaintenanceEquipmentPage() {
  const [items, setItems] = useState<MaintenanceEquipmentDto[]>([]);
  const [workcenters, setWorkcenters] = useState<MrpWorkcenterDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [category, setCategory] = useState('Máy móc sản xuất');
  const [workcenterId, setWorkcenterId] = useState('');
  const [location, setLocation] = useState('');
  const [preventiveIntervalDays, setPreventiveIntervalDays] = useState(30);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [eqList, wcList] = await Promise.all([
        apiFetch<MaintenanceEquipmentDto[]>('/maintenance/equipments'),
        apiFetch<MrpWorkcenterDto[]>('/manufacturing/workcenters').catch(
          () => [],
        ),
      ]);
      setItems(eqList);
      setWorkcenters(wcList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được thiết bị.',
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
      (e) =>
        e.code.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        (e.serialNumber || '').toLowerCase().includes(q),
    );
  }, [items, search]);

  const handleCreate = async () => {
    if (!code.trim() || !name.trim()) {
      setErrorMsg('Vui lòng nhập Mã và Tên thiết bị.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/maintenance/equipments', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          serialNumber: serialNumber.trim() || null,
          category: category.trim() || 'Máy móc sản xuất',
          workcenterId: workcenterId || null,
          location: location.trim() || null,
          preventiveIntervalDays: Number(preventiveIntervalDays) || 30,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg(`Đã thêm thiết bị ${name.trim()}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo thiết bị.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MaintenanceEquipmentDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã thiết bị',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      { accessorKey: 'name', header: 'Tên thiết bị / Máy móc' },
      {
        accessorKey: 'workcenterName',
        header: 'Trạm làm việc',
        cell: ({ row }) => row.original.workcenterName || '—',
      },
      {
        accessorKey: 'preventiveIntervalDays',
        header: 'Chu kỳ bảo dưỡng',
        cell: ({ row }) => `${row.original.preventiveIntervalDays} ngày`,
      },
      {
        accessorKey: 'nextMaintenanceDate',
        header: 'Kỳ bảo dưỡng kế tiếp',
        cell: ({ row }) => formatDate(row.original.nextMaintenanceDate),
      },
      {
        accessorKey: 'status',
        header: 'Tình trạng',
        cell: ({ row }) => {
          const st = row.original.status;
          const cls =
            st === 'operational'
              ? 'bg-emerald-100 text-emerald-800'
              : st === 'under_maintenance'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-rose-100 text-rose-800';
          return (
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
            >
              {st === 'operational'
                ? 'Hoạt động tốt'
                : st === 'under_maintenance'
                  ? 'Đang bảo dưỡng'
                  : 'Hỏng / Ngừng'}
            </span>
          );
        },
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
                    label: 'Thiết bị & Máy móc',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Thêm mới' },
                ]
              : [{ label: 'Thiết bị & Máy móc (Equipment)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setCode('');
            setName('');
            setSerialNumber('');
            setCategory('Máy móc sản xuất');
            setWorkcenterId('');
            setLocation('');
            setPreventiveIntervalDays(30);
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
            title="Đăng ký Thiết bị / Máy móc mới"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu thiết bị',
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
                    Mã thiết bị *
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="VD: EQ-LASER-01"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tên thiết bị *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Máy khắc laser khung vỏ"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Số Serial
                  </label>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Gắn với Trạm làm việc (Work Center)
                  </label>
                  <select
                    value={workcenterId}
                    onChange={(e) => setWorkcenterId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Không gắn trạm --</option>
                    {workcenters.map((wc) => (
                      <option key={wc.id} value={wc.id}>
                        {wc.code} — {wc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Chu kỳ bảo dưỡng định kỳ (ngày)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={preventiveIntervalDays}
                    onChange={(e) =>
                      setPreventiveIntervalDays(Number(e.target.value))
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Vị trí lắp đặt
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="VD: Phân xưởng 1 - Khu B"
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
                Đang tải danh sách thiết bị...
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
