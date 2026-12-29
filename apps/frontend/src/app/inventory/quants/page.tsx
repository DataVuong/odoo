'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  ProductTemplateDto,
  StockLocationDto,
  StockQuantDto,
} from '@erp/shared';
import { AlertTriangle, CheckCircle2, Package, SlidersHorizontal } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function InventoryQuantsPage() {
  const [quants, setQuants] = useState<StockQuantDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [locations, setLocations] = useState<StockLocationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>(['internal']);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [adjusting, setAdjusting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [productId, setProductId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [countedQty, setCountedQty] = useState<number>(0);
  const [lotName, setLotName] = useState('');
  const [note, setNote] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [qList, pList, lList] = await Promise.all([
        apiFetch<StockQuantDto[]>('/inventory/quants'),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
        apiFetch<StockLocationDto[]>('/inventory/locations').catch(() => []),
      ]);
      setQuants(qList);
      setProducts(pList);
      setLocations(lList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu tồn kho.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const internalLocations = useMemo(
    () => locations.filter((l) => l.usage === 'internal'),
    [locations],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quants.filter((item) => {
      if (
        activeFilters.includes('internal') &&
        item.locationUsage !== 'internal'
      ) {
        return false;
      }
      if (activeFilters.includes('positive') && item.quantity <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        (item.productName || '').toLowerCase().includes(q) ||
        (item.productSku || '').toLowerCase().includes(q) ||
        (item.locationCode || '').toLowerCase().includes(q) ||
        (item.lotName || '').toLowerCase().includes(q)
      );
    });
  }, [quants, search, activeFilters]);

  const totals = useMemo(() => {
    const internal = quants.filter((q) => q.locationUsage === 'internal');
    return {
      skus: new Set(internal.map((q) => q.productId)).size,
      totalQty: internal.reduce((s, q) => s + q.quantity, 0),
      totalValue: internal.reduce((s, q) => s + Math.max(0, q.totalValue), 0),
    };
  }, [quants]);

  const handleAdjust = async () => {
    if (!productId || !locationId) {
      setErrorMsg('Vui lòng chọn đầy đủ Sản phẩm và Vị trí kho.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await apiFetch('/inventory/adjustments', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          locationId,
          countedQty: Number(countedQty),
          lotName: lotName.trim() || null,
          note: note.trim() || null,
        }),
      });
      await loadAll();
      setAdjusting(false);
      setNoticeMsg('Đã ghi nhận kiểm kê và cập nhật số lượng tồn kho thực tế.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Lỗi khi kiểm kê tồn kho.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<StockQuantDto>[] = useMemo(
    () => [
      {
        accessorKey: 'productName',
        header: 'Sản phẩm',
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-slate-900">
              {row.original.productName || '—'}
            </div>
            {row.original.productSku && (
              <div className="text-xs text-slate-500">
                {row.original.productSku}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'locationName',
        header: 'Vị trí kho',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700">
            {row.original.locationCode} · {row.original.locationName}
          </span>
        ),
      },
      {
        accessorKey: 'lotName',
        header: 'Lô / Seri',
        cell: ({ row }) => row.original.lotName || '—',
      },
      {
        accessorKey: 'quantity',
        header: 'Tồn thực tế',
        cell: ({ row }) => (
          <span
            className={`font-semibold ${row.original.quantity < 0 ? 'text-rose-600' : 'text-slate-900'}`}
          >
            {row.original.quantity}
          </span>
        ),
      },
      {
        accessorKey: 'availableQty',
        header: 'Khả dụng',
        cell: ({ row }) => row.original.availableQty,
      },
      {
        accessorKey: 'unitCost',
        header: 'Giá vốn AVCO',
        cell: ({ row }) => formatMoney(row.original.unitCost),
      },
      {
        accessorKey: 'totalValue',
        header: 'Giá trị tồn',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {formatMoney(row.original.totalValue)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            adjusting
              ? [
                  {
                    label: 'Tồn kho & Kiểm kê',
                    onClick: () => setAdjusting(false),
                  },
                  { label: 'Kiểm kê điều chỉnh' },
                ]
              : [{ label: 'Tồn kho & Kiểm kê' }]
          }
          newLabel="Kiểm kê tồn kho"
          onNew={() => {
            setAdjusting(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setProductId(products[0]?.id || '');
            setLocationId(internalLocations[0]?.id || '');
            setCountedQty(0);
            setLotName('');
            setNote('');
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          filters={[
            { id: 'internal', label: 'Chỉ kho nội bộ' },
            { id: 'positive', label: 'Tồn > 0' },
          ]}
          activeFilters={activeFilters}
          onToggleFilter={(id) =>
            setActiveFilters((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={adjusting ? [] : ['list']}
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

        {adjusting ? (
          <FormViewShell
            title="Kiểm kê / Điều chỉnh tồn kho"
            subtitle="Cập nhật trực tiếp số lượng thực tế tại kho và đồng bộ StockQuant"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Áp dụng kiểm kê',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleAdjust(),
              },
              {
                label: 'Hủy',
                onClick: () => setAdjusting(false),
              },
            ]}
            leftFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Sản phẩm *
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Chọn sản phẩm --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku || 'N/A'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Vị trí kho nội bộ *
                  </label>
                  <select
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {internalLocations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} — {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Số lượng thực đếm *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={countedQty}
                    onChange={(e) => setCountedQty(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Mã Lô / Seri (nếu có)
                  </label>
                  <input
                    type="text"
                    value={lotName}
                    onChange={(e) => setLotName(e.target.value)}
                    placeholder="VD: LOT-2026-01"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Lý do kiểm kê
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Kiểm kê cuối tháng"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
          />
        ) : (
          <div className="space-y-4 p-4 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Package className="h-4 w-4 text-[#714b67]" /> Mặt hàng đang
                  lưu kho
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {totals.skus}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <SlidersHorizontal className="h-4 w-4 text-sky-600" /> Tổng SL
                  tồn nội bộ
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {totals.totalQty.toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-xs font-medium text-slate-500">
                  Tổng giá trị tồn kho (AVCO)
                </div>
                <div className="mt-1 text-2xl font-bold text-[#714b67]">
                  {formatMoney(totals.totalValue)}
                </div>
              </div>
            </div>

            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải tồn kho...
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
