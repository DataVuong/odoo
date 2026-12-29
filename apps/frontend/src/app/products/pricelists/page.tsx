'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { PricelistDto, ProductTemplateDto } from '@erp/shared';
import { AlertTriangle, Tag } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

function formatMoney(v: number, currency = 'VND'): string {
  if (currency === 'USD') return `$${v.toLocaleString('en-US')}`;
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function ProductPricelistsPage() {
  const [pricelists, setPricelists] = useState<PricelistDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [plList, prodList] = await Promise.all([
        apiFetch<PricelistDto[]>('/products/pricelists'),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setPricelists(plList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được bảng giá.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q),
    );
  }, [products, search]);

  const productPriceColumns: ColumnDef<ProductTemplateDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Sản phẩm',
        cell: ({ row }) => (
          <span className="font-semibold text-slate-900">
            {row.original.name}
          </span>
        ),
      },
      {
        accessorKey: 'sku',
        header: 'SKU',
        cell: ({ row }) => row.original.sku || '—',
      },
      {
        accessorKey: 'standardCost',
        header: 'Giá vốn',
        cell: ({ row }) => formatMoney(row.original.standardCost),
      },
      {
        accessorKey: 'listPrice',
        header: 'Giá niêm yết',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {formatMoney(row.original.listPrice)}
          </span>
        ),
      },
      {
        id: 'margin',
        header: 'Biên lợi nhuận',
        cell: ({ row }) => {
          const margin = row.original.listPrice - row.original.standardCost;
          return (
            <span
              className={`font-medium ${margin >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}
            >
              {formatMoney(margin)}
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
          breadcrumbs={[{ label: 'Bảng giá sản phẩm (Pricelists)' }]}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={['list']}
        />

        {errorMsg && (
          <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}

        <div className="space-y-5 p-4 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-3">
            {pricelists.length === 0 && !loading ? (
              <div className="col-span-full rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                Chưa có bảng giá riêng — hệ thống đang áp dụng trực tiếp Giá niêm
                yết trên từng sản phẩm.
              </div>
            ) : (
              pricelists.map((pl) => (
                <div
                  key={pl.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-semibold text-[#714b67]">
                      <Tag className="h-4 w-4" />
                      <span>{pl.name}</span>
                    </div>
                    <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-[#714b67]">
                      {pl.currency}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {loading ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Đang tải bảng giá...
            </div>
          ) : (
            <DataListView
              data={filteredProducts}
              columns={productPriceColumns}
            />
          )}
        </div>
      </div>
    </ProtectedShell>
  );
}
