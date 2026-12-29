'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { ProductTemplateDto, StockLotDto } from '@erp/shared';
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

export default function InventoryLotsPage() {
  const [lots, setLots] = useState<StockLotDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [productId, setProductId] = useState('');
  const [name, setName] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [note, setNote] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [lotList, prodList] = await Promise.all([
        apiFetch<StockLotDto[]>('/inventory/lots'),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setLots(lotList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được danh sách Lô/Seri.',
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
    if (!q) return lots;
    return lots.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.productName || '').toLowerCase().includes(q),
    );
  }, [lots, search]);

  const handleCreate = async () => {
    if (!productId || !name.trim()) {
      setErrorMsg('Vui lòng chọn Sản phẩm và nhập Mã Lô / Seri.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/inventory/lots', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          name: name.trim(),
          expiryDate: expiryDate
            ? new Date(`${expiryDate}T00:00:00.000Z`).toISOString()
            : null,
          note: note.trim() || null,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg(`Đã tạo Lô/Seri ${name.trim()}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo Lô/Seri.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<StockLotDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Mã Lô / Số Seri',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.name}
          </span>
        ),
      },
      {
        accessorKey: 'productName',
        header: 'Sản phẩm',
        cell: ({ row }) => row.original.productName || '—',
      },
      {
        accessorKey: 'expiryDate',
        header: 'Hạn sử dụng',
        cell: ({ row }) => {
          const exp = row.original.expiryDate;
          if (!exp) return '—';
          const isExpired = new Date(exp).getTime() < Date.now();
          return (
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${isExpired ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}
            >
              {formatDate(exp)} {isExpired ? '(Hết hạn)' : ''}
            </span>
          );
        },
      },
      {
        accessorKey: 'note',
        header: 'Ghi chú',
        cell: ({ row }) => row.original.note || '—',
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
                  { label: 'Lô / Seri', onClick: () => setCreating(false) },
                  { label: 'Tạo mới' },
                ]
              : [{ label: 'Lô / Seri' }]
          }
          newLabel="Tạo Lô / Seri"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setProductId(products[0]?.id || '');
            setName('');
            setExpiryDate('');
            setNote('');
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
            title="Tạo Lô / Số Seri mới"
            subtitle="Truy xuất nguồn gốc & theo dõi hạn sử dụng"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu Lô / Seri',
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
                    Mã Lô / Số Seri *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: LOT-2026-Q4-01"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Hạn sử dụng
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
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
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải Lô / Seri...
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
