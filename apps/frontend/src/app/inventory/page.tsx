'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  PartnerDto,
  ProductTemplateDto,
  StockLocationDto,
  StockPickingDto,
  StockPickingState,
  StockPickingType,
} from '@erp/shared';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const TYPE_LABELS: Record<StockPickingType, string> = {
  IN: 'Nhập kho',
  OUT: 'Xuất kho',
  INT: 'Chuyển nội bộ',
};

const TYPE_BADGE: Record<StockPickingType, string> = {
  IN: 'bg-emerald-100 text-emerald-800',
  OUT: 'bg-sky-100 text-sky-800',
  INT: 'bg-purple-100 text-purple-800',
};

const STATE_LABELS: Record<StockPickingState, string> = {
  draft: 'Nháp',
  ready: 'Sẵn sàng',
  done: 'Hoàn tất',
  cancel: 'Đã hủy',
};

interface DraftMoveLine {
  productId: string;
  description: string;
  demandQty: number;
  lotName: string;
  unitCost: number;
}

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
}

function InventoryPickingsContent() {
  const searchParams = useSearchParams();
  const [pickings, setPickings] = useState<StockPickingDto[]>([]);
  const [locations, setLocations] = useState<StockLocationDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Create form state
  const [pickingType, setPickingType] = useState<StockPickingType>('IN');
  const [partnerId, setPartnerId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [locationDestId, setLocationDestId] = useState('');
  const [origin, setOrigin] = useState('');
  const [note, setNote] = useState('');
  const [draftMoves, setDraftMoves] = useState<DraftMoveLine[]>([
    { productId: '', description: '', demandQty: 1, lotName: '', unitCost: 0 },
  ]);

  // Validation editable quantities/lots per moveId
  const [validateDrafts, setValidateDrafts] = useState<
    Record<string, { doneQty: number; lotName: string }>
  >({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const sourceModel = searchParams.get('sourceModel');
      const sourceId = searchParams.get('sourceId');
      const qs = new URLSearchParams();
      if (sourceModel) qs.set('sourceModel', sourceModel);
      if (sourceId) qs.set('sourceId', sourceId);
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';

      const [pickList, locList, partList, prodList] = await Promise.all([
        apiFetch<StockPickingDto[]>(`/inventory/pickings${queryStr}`),
        apiFetch<StockLocationDto[]>('/inventory/locations').catch(() => []),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setPickings(pickList);
      setLocations(locList);
      setPartners(partList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được phiếu kho.',
      );
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const partnerMap = useMemo(
    () => new Map(partners.map((p) => [p.id, p.name])),
    [partners],
  );

  const selectedPicking = useMemo(
    () => pickings.find((p) => p.id === selectedId) || null,
    [pickings, selectedId],
  );

  useEffect(() => {
    if (!selectedPicking) return;
    const next: Record<string, { doneQty: number; lotName: string }> = {};
    for (const m of selectedPicking.moves) {
      next[m.id] = {
        doneQty: m.doneQty > 0 ? m.doneQty : m.demandQty,
        lotName: m.lotName || '',
      };
    }
    setValidateDrafts(next);
  }, [selectedPicking]);

  const filteredPickings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pickings.filter((p) => {
      if (activeFilters.length > 0) {
        const typeFilters = activeFilters.filter((f) =>
          ['IN', 'OUT', 'INT'].includes(f),
        );
        const stateFilters = activeFilters.filter((f) =>
          ['ready', 'done', 'draft'].includes(f),
        );
        if (typeFilters.length > 0 && !typeFilters.includes(p.pickingType)) {
          return false;
        }
        if (stateFilters.length > 0 && !stateFilters.includes(p.state)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        (p.origin || '').toLowerCase().includes(q) ||
        (p.partnerId ? (partnerMap.get(p.partnerId) || '').toLowerCase().includes(q) : false)
      );
    });
  }, [pickings, search, activeFilters, partnerMap]);

  const openCreateForm = () => {
    setSelectedId(null);
    setCreating(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    setPickingType('IN');
    setPartnerId('');
    setLocationId('');
    setLocationDestId('');
    setOrigin('');
    setNote('');
    const firstProd = products[0];
    setDraftMoves([
      {
        productId: firstProd?.id || '',
        description: firstProd?.name || '',
        demandQty: 1,
        lotName: '',
        unitCost: firstProd?.standardCost || 0,
      },
    ]);
  };

  const handleCreatePicking = async () => {
    setErrorMsg(null);
    const validMoves = draftMoves.filter(
      (m) => m.productId && m.description.trim() && m.demandQty > 0,
    );
    if (validMoves.length === 0) {
      setErrorMsg('Cần ít nhất 1 dòng sản phẩm hợp lệ với số lượng > 0.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiFetch<StockPickingDto>('/inventory/pickings', {
        method: 'POST',
        body: JSON.stringify({
          pickingType,
          partnerId: partnerId || null,
          locationId: locationId || undefined,
          locationDestId: locationDestId || undefined,
          origin: origin.trim() || null,
          note: note.trim() || null,
          moves: validMoves.map((m) => ({
            productId: m.productId,
            description: m.description.trim(),
            demandQty: Number(m.demandQty),
            lotName: m.lotName.trim() || null,
            unitCost: Number(m.unitCost) || 0,
          })),
        }),
      });
      await loadAll();
      setCreating(false);
      setSelectedId(created.id);
      setNoticeMsg(`Đã tạo phiếu kho ${created.code}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo phiếu kho.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleValidatePicking = async () => {
    if (!selectedPicking) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setSaving(true);
    try {
      const moveUpdates = selectedPicking.moves.map((m) => {
        const draft = validateDrafts[m.id];
        return {
          moveId: m.id,
          doneQty: Number(draft?.doneQty ?? m.demandQty),
          lotName: draft?.lotName?.trim() || null,
        };
      });
      const updated = await apiFetch<StockPickingDto>(
        `/inventory/pickings/${selectedPicking.id}/validate`,
        {
          method: 'POST',
          body: JSON.stringify({ moveUpdates }),
        },
      );
      await loadAll();
      setSelectedId(updated.id);
      setNoticeMsg(
        `Đã xác nhận hoàn tất phiếu ${updated.code} và cập nhật StockQuant + bút toán định giá kho!`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không thể xác nhận phiếu kho.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<StockPickingDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã phiếu',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">{row.original.code}</span>
        ),
      },
      {
        accessorKey: 'pickingType',
        header: 'Loại',
        cell: ({ row }) => (
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_BADGE[row.original.pickingType]}`}
          >
            {TYPE_LABELS[row.original.pickingType]}
          </span>
        ),
      },
      {
        id: 'route',
        header: 'Từ → Đến',
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>{row.original.locationName || '—'}</span>
            <ArrowRight className="h-3 w-3 text-slate-400" />
            <span className="font-medium text-slate-800">
              {row.original.locationDestName || '—'}
            </span>
          </span>
        ),
      },
      {
        accessorKey: 'origin',
        header: 'Chứng từ gốc',
        cell: ({ row }) => row.original.origin || '—',
      },
      {
        id: 'partner',
        header: 'Đối tác',
        cell: ({ row }) =>
          row.original.partnerId
            ? partnerMap.get(row.original.partnerId) || '—'
            : '—',
      },
      {
        id: 'qc',
        header: 'QC',
        cell: ({ row }) =>
          row.original.pendingQualityChecks > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              <ShieldAlert className="h-3 w-3" />
              Chờ {row.original.pendingQualityChecks} QC
            </span>
          ) : (
            <span className="text-xs text-slate-400">—</span>
          ),
      },
      {
        accessorKey: 'state',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const st = row.original.state;
          const cls =
            st === 'done'
              ? 'bg-emerald-100 text-emerald-800'
              : st === 'ready'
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
        header: 'Ngày dự kiến',
        cell: ({ row }) => formatDate(row.original.scheduledDate),
      },
    ],
    [partnerMap],
  );

  const isFormOpen = creating || Boolean(selectedPicking);

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  {
                    label: 'Phiếu kho',
                    onClick: () => {
                      setCreating(false);
                      setSelectedId(null);
                    },
                  },
                  { label: 'Tạo mới' },
                ]
              : selectedPicking
                ? [
                    {
                      label: 'Phiếu kho',
                      onClick: () => setSelectedId(null),
                    },
                    { label: selectedPicking.code },
                  ]
                : [{ label: 'Phiếu kho' }]
          }
          newLabel="Mới"
          onNew={openCreateForm}
          searchQuery={search}
          onSearchChange={setSearch}
          filters={[
            { id: 'IN', label: 'Nhập kho (IN)' },
            { id: 'OUT', label: 'Xuất kho (OUT)' },
            { id: 'INT', label: 'Nội bộ (INT)' },
            { id: 'ready', label: 'Sẵn sàng' },
            { id: 'done', label: 'Hoàn tất' },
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
            title="Tạo phiếu kho mới"
            subtitle="Hệ thống kho kép (Double-entry Stock Move)"
            statuses={[
              { id: 'draft', label: 'Nháp' },
              { id: 'ready', label: 'Sẵn sàng' },
              { id: 'done', label: 'Hoàn tất' },
            ]}
            activeStatus="draft"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu phiếu kho',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleCreatePicking(),
              },
              {
                label: 'Hủy',
                onClick: () => setCreating(false),
              },
            ]}
            leftFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Loại phiếu *
                  </label>
                  <select
                    value={pickingType}
                    onChange={(e) =>
                      setPickingType(e.target.value as StockPickingType)
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="IN">Nhập kho (IN)</option>
                    <option value="OUT">Xuất kho (OUT)</option>
                    <option value="INT">Chuyển kho nội bộ (INT)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Đối tác (NCC / Khách hàng)
                  </label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Không chọn --</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Chứng từ gốc (Origin)
                  </label>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="VD: PO/2026/0001 hoặc Chuyển kho định kỳ"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Vị trí nguồn (để trống = mặc định theo loại phiếu)
                  </label>
                  <select
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Mặc định --</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.code} — {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Vị trí đích (để trống = mặc định theo loại phiếu)
                  </label>
                  <select
                    value={locationDestId}
                    onChange={(e) => setLocationDestId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Mặc định --</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.code} — {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Ghi chú
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            tabs={[
              {
                id: 'moves',
                label: 'Chi tiết dịch chuyển hàng hóa',
                content: (
                  <div className="space-y-3">
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Sản phẩm</th>
                            <th className="px-3 py-2">SL yêu cầu</th>
                            <th className="px-3 py-2">Mã Lô / Seri</th>
                            <th className="px-3 py-2">Đơn giá vốn</th>
                            <th className="w-10 px-2 py-2" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {draftMoves.map((line, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2">
                                <select
                                  value={line.productId}
                                  onChange={(e) => {
                                    const p = products.find(
                                      (x) => x.id === e.target.value,
                                    );
                                    setDraftMoves((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              productId: e.target.value,
                                              description: p?.name || row.description,
                                              unitCost: p?.standardCost ?? row.unitCost,
                                            }
                                          : row,
                                      ),
                                    );
                                  }}
                                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                                >
                                  <option value="">-- Chọn sản phẩm --</option>
                                  {products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name} ({p.sku || 'N/A'})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0.01}
                                  step={1}
                                  value={line.demandQty}
                                  onChange={(e) =>
                                    setDraftMoves((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              demandQty: Number(e.target.value),
                                            }
                                          : row,
                                      ),
                                    )
                                  }
                                  className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={line.lotName}
                                  onChange={(e) =>
                                    setDraftMoves((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? { ...row, lotName: e.target.value }
                                          : row,
                                      ),
                                    )
                                  }
                                  placeholder="VD: LOT-2026-01"
                                  className="w-36 rounded border border-slate-300 px-2 py-1 text-sm"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={line.unitCost}
                                  onChange={(e) =>
                                    setDraftMoves((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              unitCost: Number(e.target.value),
                                            }
                                          : row,
                                      ),
                                    )
                                  }
                                  className="w-32 rounded border border-slate-300 px-2 py-1 text-sm"
                                />
                              </td>
                              <td className="px-2 py-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftMoves((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    )
                                  }
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftMoves((prev) => [
                          ...prev,
                          {
                            productId: '',
                            description: '',
                            demandQty: 1,
                            lotName: '',
                            unitCost: 0,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#714b67]/30 px-3 py-1.5 text-xs font-medium text-[#714b67] hover:bg-[#714b67]/5"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm dòng sản phẩm
                    </button>
                  </div>
                ),
              },
            ]}
          />
        ) : selectedPicking ? (
          <FormViewShell
            title={selectedPicking.code}
            subtitle={`${TYPE_LABELS[selectedPicking.pickingType]} · ${selectedPicking.origin || 'Phiếu kho thủ công'}`}
            statuses={[
              { id: 'draft', label: 'Nháp' },
              { id: 'ready', label: 'Sẵn sàng' },
              { id: 'done', label: 'Hoàn tất' },
            ]}
            activeStatus={selectedPicking.state}
            actions={[
              ...(selectedPicking.state !== 'done' &&
              selectedPicking.state !== 'cancel'
                ? [
                    {
                      label: saving
                        ? 'Đang xác nhận...'
                        : 'Xác nhận phiếu kho (Validate)',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () => void handleValidatePicking(),
                    },
                  ]
                : []),
              {
                label: 'Quay lại danh sách',
                onClick: () => setSelectedId(null),
              },
            ]}
            leftFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Loại phiếu:</dt>
                  <dd className="font-medium">
                    {TYPE_LABELS[selectedPicking.pickingType]}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Đối tác:</dt>
                  <dd className="font-medium">
                    {selectedPicking.partnerId
                      ? partnerMap.get(selectedPicking.partnerId) || '—'
                      : '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Chứng từ gốc:</dt>
                  <dd className="font-medium">
                    {selectedPicking.origin || '—'}
                  </dd>
                </div>
              </dl>
            }
            rightFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Vị trí nguồn:</dt>
                  <dd className="font-medium">
                    {selectedPicking.locationName || '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Vị trí đích:</dt>
                  <dd className="font-medium">
                    {selectedPicking.locationDestName || '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Ngày hoàn tất:</dt>
                  <dd className="font-medium">
                    {formatDate(selectedPicking.doneDate)}
                  </dd>
                </div>
              </dl>
            }
            tabs={[
              {
                id: 'moves',
                label: `Dịch chuyển (${selectedPicking.moves.length})`,
                content: (
                  <div className="space-y-3">
                    {selectedPicking.pendingQualityChecks > 0 &&
                      selectedPicking.state !== 'done' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                          <div className="flex items-center gap-2 font-medium">
                            <ShieldAlert className="h-4 w-4 text-amber-600" />
                            <span>
                              Cổng kiểm soát chất lượng (Quality Gate): Phiếu này
                              còn {selectedPicking.pendingQualityChecks} phiếu QC
                              chưa kiểm tra — cần hoàn thành QC trước khi xác
                              nhận phiếu kho.
                            </span>
                          </div>
                          <Link
                            href="/quality"
                            className="rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                          >
                            Mở phiếu kiểm tra QC →
                          </Link>
                        </div>
                      )}

                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Sản phẩm</th>
                            <th className="px-3 py-2 text-right">SL yêu cầu</th>
                            <th className="px-3 py-2 text-right">
                              SL thực hiện
                            </th>
                            <th className="px-3 py-2">Lô / Seri</th>
                            <th className="px-3 py-2 text-right">
                              Đơn giá vốn
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {selectedPicking.moves.map((m) => {
                            const draft = validateDrafts[m.id] || {
                              doneQty: m.doneQty || m.demandQty,
                              lotName: m.lotName || '',
                            };
                            const editable =
                              selectedPicking.state !== 'done' &&
                              selectedPicking.state !== 'cancel';
                            return (
                              <tr key={m.id}>
                                <td className="px-3 py-2 font-medium text-slate-800">
                                  {m.productName || m.description}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {m.demandQty}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {editable ? (
                                    <input
                                      type="number"
                                      min={0}
                                      value={draft.doneQty}
                                      onChange={(e) =>
                                        setValidateDrafts((prev) => ({
                                          ...prev,
                                          [m.id]: {
                                            ...draft,
                                            doneQty: Number(e.target.value),
                                          },
                                        }))
                                      }
                                      className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-sm"
                                    />
                                  ) : (
                                    <span className="font-semibold text-emerald-700">
                                      {m.doneQty}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  {editable ? (
                                    <input
                                      type="text"
                                      value={draft.lotName}
                                      onChange={(e) =>
                                        setValidateDrafts((prev) => ({
                                          ...prev,
                                          [m.id]: {
                                            ...draft,
                                            lotName: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="Mã lô (tùy chọn)"
                                      className="w-36 rounded border border-slate-300 px-2 py-1 text-sm"
                                    />
                                  ) : (
                                    <span>{m.lotName || '—'}</span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {formatMoney(m.unitCost)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
            ]}
            chatter={{
              resModel: 'stock.picking',
              resId: selectedPicking.id,
            }}
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải danh sách phiếu kho...
              </div>
            ) : (
              <DataListView
                data={filteredPickings}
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

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <ProtectedShell>
          <div className="p-8 text-sm text-slate-500">Đang tải kho vận...</div>
        </ProtectedShell>
      }
    >
      <InventoryPickingsContent />
    </Suspense>
  );
}
