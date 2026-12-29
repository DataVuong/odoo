'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import type { MrpBomDto, MrpProductionDto } from '@erp/shared';
import { AlertTriangle, CheckCircle2, Factory, Wrench } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const STATE_LABELS: Record<MrpProductionDto['state'], string> = {
  draft: 'Nháp',
  confirmed: 'Đã xác nhận',
  in_progress: 'Đang sản xuất',
  done: 'Hoàn thành',
  cancel: 'Đã hủy',
};

const WO_LABELS: Record<string, string> = {
  pending: 'Chờ làm',
  in_progress: 'Đang chạy',
  paused: 'Tạm dừng',
  done: 'Xong',
};

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
}

export default function ManufacturingPage() {
  const router = useRouter();
  const [productions, setProductions] = useState<MrpProductionDto[]>([]);
  const [boms, setBoms] = useState<MrpBomDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [bomId, setBomId] = useState('');
  const [qtyToProduce, setQtyToProduce] = useState(1);
  const [note, setNote] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [moList, bomList] = await Promise.all([
        apiFetch<MrpProductionDto[]>('/manufacturing/productions'),
        apiFetch<MrpBomDto[]>('/manufacturing/boms').catch(() => []),
      ]);
      setProductions(moList);
      setBoms(bomList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được lệnh sản xuất.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeBoms = useMemo(() => boms.filter((b) => b.isActive), [boms]);

  const selectedMo = useMemo(
    () => productions.find((p) => p.id === selectedId) || null,
    [productions, selectedId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return productions.filter((mo) => {
      if (activeFilters.length > 0 && !activeFilters.includes(mo.state)) {
        return false;
      }
      if (!q) return true;
      return (
        mo.code.toLowerCase().includes(q) ||
        (mo.productName || '').toLowerCase().includes(q) ||
        (mo.bomCode || '').toLowerCase().includes(q)
      );
    });
  }, [productions, search, activeFilters]);

  const handleCreate = async () => {
    if (!bomId || qtyToProduce <= 0) {
      setErrorMsg('Vui lòng chọn Định mức BOM và Số lượng sản xuất > 0.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await apiFetch<MrpProductionDto>(
        '/manufacturing/productions',
        {
          method: 'POST',
          body: JSON.stringify({
            bomId,
            qtyToProduce: Number(qtyToProduce),
            note: note.trim() || null,
          }),
        },
      );
      await loadAll();
      setCreating(false);
      setSelectedId(created.id);
      setNoticeMsg(`Đã tạo Lệnh sản xuất ${created.code}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo lệnh sản xuất.',
      );
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (endpoint: string, successText: string) => {
    if (!selectedMo) return;
    setSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await apiFetch(`/manufacturing/productions/${selectedMo.id}/${endpoint}`, {
        method: 'POST',
      });
      await loadAll();
      setNoticeMsg(successText);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Thao tác lệnh sản xuất thất bại.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MrpProductionDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã MO',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'productName',
        header: 'Thành phẩm',
        cell: ({ row }) => (
          <span className="font-medium text-slate-900">
            {row.original.productName || '—'}
          </span>
        ),
      },
      {
        id: 'bom',
        header: 'BOM',
        cell: ({ row }) =>
          row.original.bomCode
            ? `${row.original.bomCode} (v${row.original.bomVersion ?? 1})`
            : '—',
      },
      {
        id: 'qty',
        header: 'SL SX / Kế hoạch',
        cell: ({ row }) =>
          `${row.original.qtyProduced} / ${row.original.qtyToProduce}`,
      },
      {
        accessorKey: 'totalCost',
        header: 'Tổng giá thành',
        cell: ({ row }) =>
          row.original.totalCost > 0
            ? formatMoney(row.original.totalCost)
            : '—',
      },
      {
        accessorKey: 'state',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const st = row.original.state;
          const cls =
            st === 'done'
              ? 'bg-emerald-100 text-emerald-800'
              : st === 'in_progress'
                ? 'bg-amber-100 text-amber-800'
                : st === 'confirmed'
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-slate-100 text-slate-700';
          return (
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
            >
              {STATE_LABELS[st]}
            </span>
          );
        },
      },
      {
        accessorKey: 'scheduledDate',
        header: 'Ngày kế hoạch',
        cell: ({ row }) => formatDate(row.original.scheduledDate),
      },
    ],
    [],
  );

  const isFormOpen = creating || Boolean(selectedMo);

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  {
                    label: 'Lệnh sản xuất',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo mới' },
                ]
              : selectedMo
                ? [
                    {
                      label: 'Lệnh sản xuất',
                      onClick: () => setSelectedId(null),
                    },
                    { label: selectedMo.code },
                  ]
                : [{ label: 'Lệnh sản xuất (Manufacturing Orders)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setSelectedId(null);
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setBomId(activeBoms[0]?.id || boms[0]?.id || '');
            setQtyToProduce(2);
            setNote('');
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          filters={[
            { id: 'draft', label: 'Nháp' },
            { id: 'confirmed', label: 'Đã xác nhận' },
            { id: 'in_progress', label: 'Đang sản xuất' },
            { id: 'done', label: 'Hoàn thành' },
          ]}
          activeFilters={activeFilters}
          onToggleFilter={(id) =>
            setActiveFilters((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={isFormOpen ? [] : ['list']}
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
            title="Tạo Lệnh sản xuất mới (MO)"
            subtitle="Tự động sinh các Công đoạn xưởng (Work Orders) theo Quy trình công nghệ trong BOM"
            statuses={[
              { id: 'draft', label: 'Nháp' },
              { id: 'confirmed', label: 'Xác nhận' },
              { id: 'in_progress', label: 'Đang SX' },
              { id: 'done', label: 'Hoàn thành' },
            ]}
            activeStatus="draft"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Tạo Lệnh sản xuất',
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
                    Định mức nguyên vật liệu (BOM đang hiệu lực) *
                  </label>
                  <select
                    value={bomId}
                    onChange={(e) => setBomId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Chọn BOM --</option>
                    {activeBoms.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} (v{b.version}) — {b.productName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Số lượng cần sản xuất *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={qtyToProduce}
                    onChange={(e) => setQtyToProduce(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Ghi chú kế hoạch
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: Sản xuất bổ sung cho đơn hàng đại lý"
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            }
          />
        ) : selectedMo ? (
          <FormViewShell
            title={selectedMo.code}
            subtitle={`${selectedMo.productName || '—'} · BOM ${selectedMo.bomCode || '—'} (v${selectedMo.bomVersion ?? 1})`}
            statuses={[
              { id: 'draft', label: 'Nháp' },
              { id: 'confirmed', label: 'Đã xác nhận' },
              { id: 'in_progress', label: 'Đang SX' },
              { id: 'done', label: 'Hoàn thành' },
            ]}
            activeStatus={selectedMo.state}
            smartButtons={[
              {
                label: 'Mở Điều hành xưởng',
                value: selectedMo.workorders.length,
                icon: <Wrench className="h-4 w-4 text-[#714b67]" />,
                onClick: () => router.push('/shop-floor'),
              },
              {
                label: 'Xem tồn kho',
                value: 'Kho',
                icon: <Factory className="h-4 w-4 text-[#714b67]" />,
                onClick: () => router.push('/inventory/quants'),
              },
            ]}
            actions={[
              ...(selectedMo.state === 'draft'
                ? [
                    {
                      label: saving ? 'Đang xử lý...' : 'Xác nhận lệnh SX',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () =>
                        void runAction(
                          'confirm',
                          'Đã xác nhận Lệnh sản xuất và mở các công đoạn tại Shop Floor!',
                        ),
                    },
                  ]
                : []),
              ...(selectedMo.state === 'confirmed' ||
              selectedMo.state === 'in_progress'
                ? [
                    {
                      label: saving
                        ? 'Đang hạch toán...'
                        : 'Hoàn thành SX (Trừ NVL & Nhập thành phẩm)',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () =>
                        void runAction(
                          'complete',
                          'Đã hoàn thành sản xuất: tự động trừ nguyên vật liệu, nhập thành phẩm vào kho và tính giá thành!',
                        ),
                    },
                  ]
                : []),
              { label: 'Quay lại', onClick: () => setSelectedId(null) },
            ]}
            leftFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Thành phẩm:</dt>
                  <dd className="font-semibold">{selectedMo.productName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Số lượng sản xuất:</dt>
                  <dd className="font-semibold">
                    {selectedMo.qtyProduced} / {selectedMo.qtyToProduce}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Ngày kế hoạch:</dt>
                  <dd>{formatDate(selectedMo.scheduledDate)}</dd>
                </div>
              </dl>
            }
            rightFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Đơn giá thành thực tế:</dt>
                  <dd className="font-semibold text-[#714b67]">
                    {selectedMo.unitCost > 0
                      ? formatMoney(selectedMo.unitCost)
                      : 'Chưa chốt'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Tổng giá thành (NVL + Máy):</dt>
                  <dd className="font-bold text-[#714b67]">
                    {selectedMo.totalCost > 0
                      ? formatMoney(selectedMo.totalCost)
                      : 'Chưa chốt'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Hoàn tất lúc:</dt>
                  <dd>{formatDate(selectedMo.completedAt)}</dd>
                </div>
              </dl>
            }
            tabs={[
              {
                id: 'workorders',
                label: `Công đoạn xưởng (${selectedMo.workorders.length})`,
                content: (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">STT</th>
                          <th className="px-3 py-2">Công đoạn</th>
                          <th className="px-3 py-2">Trạm làm việc</th>
                          <th className="px-3 py-2 text-right">
                            Định mức (phút)
                          </th>
                          <th className="px-3 py-2 text-right">
                            Thực tế (phút)
                          </th>
                          <th className="px-3 py-2">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedMo.workorders.map((wo) => (
                          <tr key={wo.id}>
                            <td className="px-3 py-2">{wo.sequence}</td>
                            <td className="px-3 py-2 font-medium">{wo.name}</td>
                            <td className="px-3 py-2">
                              {wo.workcenterName || '—'}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {wo.durationExpectedMin}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {wo.durationActualMin.toFixed(1)}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                  wo.state === 'done'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : wo.state === 'in_progress'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {WO_LABELS[wo.state] || wo.state}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ),
              },
            ]}
            chatter={{
              resModel: 'mrp.production',
              resId: selectedMo.id,
            }}
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải lệnh sản xuất...
              </div>
            ) : (
              <DataListView
                data={filtered}
                columns={columns}
                onRowClick={(row) => {
                  setErrorMsg(null);
                  setNoticeMsg(null);
                  setSelectedId(row.id);
                }}
              />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
