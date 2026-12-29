'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  PartnerDto,
  ProductTemplateDto,
  PurchaseRequisitionDto,
} from '@erp/shared';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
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

export default function PurchaseRequisitionsPage() {
  const [items, setItems] = useState<PurchaseRequisitionDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [requisitionType, setRequisitionType] = useState<'blanket' | 'tender'>(
    'blanket',
  );
  const [partnerId, setPartnerId] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<
    Array<{
      productId: string;
      productName: string;
      quantity: number;
      targetPrice: number;
    }>
  >([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [reqList, partList, prodList] = await Promise.all([
        apiFetch<PurchaseRequisitionDto[]>('/purchase/requisitions'),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setItems(reqList);
      setPartners(partList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được thỏa thuận khung.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const partnerMap = useMemo(
    () => new Map(partners.map((p) => [p.id, p.name])),
    [partners],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q),
    );
  }, [items, search]);

  const handleCreate = async () => {
    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập Tên thỏa thuận khung.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/purchase/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          requisitionType,
          partnerId: partnerId || null,
          dateEnd: dateEnd
            ? new Date(`${dateEnd}T00:00:00.000Z`).toISOString()
            : null,
          note: note.trim() || null,
          lines: lines.filter((l) => l.productId && l.quantity > 0),
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg('Đã tạo thỏa thuận khung mua hàng.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không thể tạo thỏa thuận khung.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<PurchaseRequisitionDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã thỏa thuận',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Tên thỏa thuận / Gói thầu',
      },
      {
        accessorKey: 'requisitionType',
        header: 'Loại',
        cell: ({ row }) =>
          row.original.requisitionType === 'blanket'
            ? 'Đơn đặt hàng khung'
            : 'Mời chào giá (Tender)',
      },
      {
        id: 'partner',
        header: 'Nhà cung cấp',
        cell: ({ row }) =>
          row.original.partnerId
            ? partnerMap.get(row.original.partnerId) || '—'
            : 'Nhiều NCC',
      },
      {
        id: 'items',
        header: 'Cam kết',
        cell: ({ row }) =>
          row.original.lines.length > 0
            ? `${row.original.lines.length} mặt hàng (${formatMoney(row.original.lines.reduce((s, l) => s + l.quantity * l.targetPrice, 0))})`
            : '—',
      },
    ],
    [partnerMap],
  );

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  {
                    label: 'Thỏa thuận khung',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo mới' },
                ]
              : [{ label: 'Thỏa thuận khung & Đấu thầu (Requisitions)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setName('');
            setRequisitionType('blanket');
            setPartnerId('');
            setDateEnd('');
            setNote('');
            const p = products[0];
            setLines(
              p
                ? [
                    {
                      productId: p.id,
                      productName: p.name,
                      quantity: 100,
                      targetPrice: p.standardCost || 0,
                    },
                  ]
                : [],
            );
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
            title="Tạo Thỏa thuận khung / Mời chào giá"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu thỏa thuận',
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
                    Tên thỏa thuận *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Hợp đồng khung cung ứng vật tư 2026"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Loại thỏa thuận
                  </label>
                  <select
                    value={requisitionType}
                    onChange={(e) =>
                      setRequisitionType(
                        e.target.value as 'blanket' | 'tender',
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="blanket">Đơn đặt hàng khung (Blanket)</option>
                    <option value="tender">Mời chào giá cạnh tranh (Tender)</option>
                  </select>
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Nhà cung cấp chính
                  </label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Mở rộng nhiều NCC --</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Ngày hết hiệu lực
                  </label>
                  <input
                    type="date"
                    value={dateEnd}
                    onChange={(e) => setDateEnd(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            tabs={[
              {
                id: 'lines',
                label: 'Hàng hóa cam kết',
                content: (
                  <div className="space-y-3">
                    {lines.map((l, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <select
                          value={l.productId}
                          onChange={(e) => {
                            const p = products.find(
                              (x) => x.id === e.target.value,
                            );
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      productId: e.target.value,
                                      productName: p?.name || '',
                                      targetPrice: p?.standardCost || 0,
                                    }
                                  : row,
                              ),
                            );
                          }}
                          className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                        >
                          <option value="">-- Chọn sản phẩm --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={l.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, quantity: Number(e.target.value) }
                                  : row,
                              ),
                            )
                          }
                          placeholder="SL"
                          className="w-24 rounded border border-slate-300 px-2 py-1.5 text-sm"
                        />
                        <input
                          type="number"
                          min={0}
                          value={l.targetPrice}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      targetPrice: Number(e.target.value),
                                    }
                                  : row,
                              ),
                            )
                          }
                          placeholder="Giá mục tiêu"
                          className="w-36 rounded border border-slate-300 px-2 py-1.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => [
                          ...prev,
                          {
                            productId: '',
                            productName: '',
                            quantity: 10,
                            targetPrice: 0,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#714b67]/30 px-3 py-1.5 text-xs font-medium text-[#714b67]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm hàng hóa
                    </button>
                  </div>
                ),
              },
            ]}
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải thỏa thuận khung...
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
