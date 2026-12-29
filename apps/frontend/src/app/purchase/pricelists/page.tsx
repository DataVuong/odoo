'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  PartnerDto,
  ProductTemplateDto,
  VendorPricelistDto,
} from '@erp/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

function formatMoney(v: number, currency = 'VND'): string {
  if (currency === 'USD') return `$${v.toLocaleString('en-US')}`;
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function PurchasePricelistsPage() {
  const [items, setItems] = useState<VendorPricelistDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [partnerId, setPartnerId] = useState('');
  const [productId, setProductId] = useState('');
  const [minQty, setMinQty] = useState(1);
  const [price, setPrice] = useState(0);
  const [leadTimeDays, setLeadTimeDays] = useState(3);
  const [currency, setCurrency] = useState('VND');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [plList, partList, prodList] = await Promise.all([
        apiFetch<VendorPricelistDto[]>('/purchase/pricelists'),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setItems(plList);
      setPartners(partList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được bảng giá NCC.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const vendors = useMemo(() => {
    const v = partners.filter((p) => p.isVendor);
    return v.length > 0 ? v : partners;
  }, [partners]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        (i.partnerName || '').toLowerCase().includes(q) ||
        (i.productName || '').toLowerCase().includes(q),
    );
  }, [items, search]);

  const handleCreate = async () => {
    if (!partnerId || !productId) {
      setErrorMsg('Vui lòng chọn Nhà cung cấp và Sản phẩm.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/purchase/pricelists', {
        method: 'POST',
        body: JSON.stringify({
          partnerId,
          productId,
          minQty: Number(minQty) || 1,
          price: Number(price) || 0,
          leadTimeDays: Number(leadTimeDays) || 0,
          currency,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg('Đã thêm bảng giá Nhà cung cấp.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể lưu bảng giá NCC.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<VendorPricelistDto>[] = useMemo(
    () => [
      {
        accessorKey: 'partnerName',
        header: 'Nhà cung cấp',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.partnerName || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'productName',
        header: 'Sản phẩm',
        cell: ({ row }) => row.original.productName || '—',
      },
      {
        accessorKey: 'minQty',
        header: 'SL tối thiểu',
      },
      {
        accessorKey: 'price',
        header: 'Giá nhập',
        cell: ({ row }) => (
          <span className="font-semibold">
            {formatMoney(row.original.price, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: 'leadTimeDays',
        header: 'Thời gian giao',
        cell: ({ row }) => `${row.original.leadTimeDays} ngày`,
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
                    label: 'Bảng giá NCC',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Thêm mới' },
                ]
              : [{ label: 'Bảng giá Nhà cung cấp' }]
          }
          newLabel="Mới"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setPartnerId(vendors[0]?.id || '');
            setProductId(products[0]?.id || '');
            setMinQty(1);
            setPrice(products[0]?.standardCost || 0);
            setLeadTimeDays(3);
            setCurrency('VND');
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
            title="Thêm Bảng giá Nhà cung cấp"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu bảng giá',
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
                    Nhà cung cấp *
                  </label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Sản phẩm *
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            }
            rightFields={
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giá nhập
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tiền tệ
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="VND">VND</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    SL tối thiểu
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={minQty}
                    onChange={(e) => setMinQty(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Lead time (ngày)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(Number(e.target.value))}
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
                Đang tải bảng giá NCC...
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
