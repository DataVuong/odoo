'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  ProductTemplateDto,
  ReorderingRuleDto,
  StockLocationDto,
} from '@erp/shared';
import { AlertTriangle, CheckCircle2, ShoppingBag } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function InventoryReorderingPage() {
  const [rules, setRules] = useState<ReorderingRuleDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [locations, setLocations] = useState<StockLocationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [productId, setProductId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [minQty, setMinQty] = useState(10);
  const [maxQty, setMaxQty] = useState(50);
  const [qtyMultiple, setQtyMultiple] = useState(1);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ruleList, prodList, locList] = await Promise.all([
        apiFetch<ReorderingRuleDto[]>('/inventory/reordering-rules'),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
        apiFetch<StockLocationDto[]>('/inventory/locations').catch(() => []),
      ]);
      setRules(ruleList);
      setProducts(prodList);
      setLocations(locList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được quy tắc tái đặt hàng.',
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
    return rules.filter((r) => {
      if (activeFilters.includes('needsReorder') && !r.needsReorder) {
        return false;
      }
      if (!q) return true;
      return (
        (r.productName || '').toLowerCase().includes(q) ||
        (r.locationName || '').toLowerCase().includes(q)
      );
    });
  }, [rules, search, activeFilters]);

  const handleCreate = async () => {
    if (!productId || !locationId || maxQty <= 0) {
      setErrorMsg('Vui lòng chọn Sản phẩm, Vị trí kho và SL tối đa > 0.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/inventory/reordering-rules', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          locationId,
          minQty: Number(minQty),
          maxQty: Number(maxQty),
          qtyMultiple: Number(qtyMultiple) || 1,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg('Đã lưu quy tắc tái đặt hàng.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu quy tắc tái đặt hàng.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<ReorderingRuleDto>[] = useMemo(
    () => [
      {
        accessorKey: 'productName',
        header: 'Sản phẩm',
        cell: ({ row }) => (
          <span className="font-semibold text-slate-900">
            {row.original.productName || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'locationName',
        header: 'Vị trí kho',
        cell: ({ row }) => row.original.locationName || '—',
      },
      {
        accessorKey: 'currentQty',
        header: 'Tồn hiện tại',
        cell: ({ row }) => (
          <span
            className={`font-semibold ${row.original.needsReorder ? 'text-rose-600' : 'text-emerald-700'}`}
          >
            {row.original.currentQty}
          </span>
        ),
      },
      {
        id: 'bounds',
        header: 'Ngưỡng Min / Max',
        cell: ({ row }) => `${row.original.minQty} / ${row.original.maxQty}`,
      },
      {
        accessorKey: 'needsReorder',
        header: 'Trạng thái',
        cell: ({ row }) =>
          row.original.needsReorder ? (
            <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
              Cần đặt bù +{row.original.suggestedOrderQty}
            </span>
          ) : (
            <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
              Đủ hàng
            </span>
          ),
      },
      {
        id: 'action',
        header: 'Hành động',
        cell: ({ row }) =>
          row.original.needsReorder ? (
            <Link
              href={`/purchase?new=1&productId=${row.original.productId}&qty=${row.original.suggestedOrderQty}`}
              className="inline-flex items-center gap-1 rounded-md bg-[#714b67] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#5e3d56]"
            >
              <ShoppingBag className="h-3 w-3" /> Tạo RFQ mua bù
            </Link>
          ) : (
            <span className="text-xs text-slate-400">—</span>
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
            creating
              ? [
                  {
                    label: 'Tái đặt hàng',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo quy tắc' },
                ]
              : [{ label: 'Quy tắc tái đặt hàng (Reordering Rules)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setProductId(products[0]?.id || '');
            setLocationId(internalLocations[0]?.id || '');
            setMinQty(10);
            setMaxQty(50);
            setQtyMultiple(1);
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          filters={[{ id: 'needsReorder', label: 'Đang thiếu hàng' }]}
          activeFilters={activeFilters}
          onToggleFilter={(id) =>
            setActiveFilters((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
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
            title="Thiết lập quy tắc tái đặt hàng"
            subtitle="Cảnh báo tồn kho dưới ngưỡng Min và đề xuất số lượng đặt hàng tới Max"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu quy tắc',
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
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Vị trí kho *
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
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    SL Tối thiểu (Min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minQty}
                    onChange={(e) => setMinQty(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    SL Tối đa (Max)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={maxQty}
                    onChange={(e) => setMaxQty(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Bội số đặt
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={qtyMultiple}
                    onChange={(e) => setQtyMultiple(Number(e.target.value))}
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
                Đang tải quy tắc tái đặt hàng...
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
