'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  PartnerDto,
  ProductTemplateDto,
  PurchaseOrderDto,
  PurchaseOrderState,
  ThreeWayMatchDto,
} from '@erp/shared';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Plus,
  Trash2,
  Truck,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const STATE_LABELS: Record<PurchaseOrderState, string> = {
  rfq: 'Yêu cầu báo giá',
  sent: 'Đã gửi NCC',
  purchase: 'Đơn mua hàng',
  done: 'Hoàn tất',
  cancel: 'Đã hủy',
};

const MATCH_STATUS_META: Record<
  string,
  { label: string; badge: string }
> = {
  matched: { label: 'Khớp 3 chiều', badge: 'bg-emerald-100 text-emerald-800' },
  waiting_receipt: {
    label: 'Chờ nhập kho',
    badge: 'bg-sky-100 text-sky-800',
  },
  waiting_bill: {
    label: 'Chờ hóa đơn NCC',
    badge: 'bg-amber-100 text-amber-800',
  },
  over_billed: {
    label: 'Lập vượt số nhận',
    badge: 'bg-rose-100 text-rose-800',
  },
};

interface DraftPoLine {
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
}

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
}

function PurchaseOrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [matchData, setMatchData] = useState<ThreeWayMatchDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Create form state
  const [partnerId, setPartnerId] = useState('');
  const [expectedDate, setExpectedDate] = useState(() =>
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  );
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftPoLine[]>([
    { productId: '', description: '', quantity: 1, unitPrice: 0, taxRate: 10 },
  ]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [poList, partList, prodList] = await Promise.all([
        apiFetch<PurchaseOrderDto[]>('/purchase/orders'),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setOrders(poList);
      setPartners(partList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được đơn mua hàng.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Support deep link from Reordering Rules: /purchase?new=1&productId=...&qty=...
  useEffect(() => {
    if (
      searchParams.get('new') === '1' &&
      !creating &&
      !selectedId &&
      products.length > 0
    ) {
      const pid = searchParams.get('productId') || '';
      const qty = Number(searchParams.get('qty') || 1) || 1;
      const prod = products.find((p) => p.id === pid) || products[0];
      const vendor = partners.find((p) => p.isVendor) || partners[0];
      setCreating(true);
      setPartnerId(vendor?.id || '');
      setNote(
        pid
          ? `Tự động đề xuất từ quy tắc tái đặt hàng (${prod?.name || ''})`
          : '',
      );
      setLines([
        {
          productId: prod?.id || '',
          description: prod?.name || '',
          quantity: qty,
          unitPrice: prod?.standardCost || 0,
          taxRate: 10,
        },
      ]);
    }
  }, [searchParams, creating, selectedId, products, partners]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedId) || null,
    [orders, selectedId],
  );

  useEffect(() => {
    if (!selectedOrder) {
      setMatchData(null);
      return;
    }
    let active = true;
    apiFetch<ThreeWayMatchDto>(
      `/purchase/orders/${selectedOrder.id}/three-way-match`,
    )
      .then((res) => {
        if (active) setMatchData(res);
      })
      .catch(() => {
        if (active) setMatchData(null);
      });
    return () => {
      active = false;
    };
  }, [selectedOrder]);

  const partnerMap = useMemo(
    () => new Map(partners.map((p) => [p.id, p.name])),
    [partners],
  );

  const vendors = useMemo(() => {
    const v = partners.filter((p) => p.isVendor);
    return v.length > 0 ? v : partners;
  }, [partners]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (activeFilters.length > 0 && !activeFilters.includes(o.state)) {
        return false;
      }
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        (partnerMap.get(o.partnerId) || '').toLowerCase().includes(q)
      );
    });
  }, [orders, search, activeFilters, partnerMap]);

  const draftTotals = useMemo(() => {
    let untaxed = 0;
    let tax = 0;
    for (const l of lines) {
      const sub = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
      untaxed += sub;
      tax += sub * ((Number(l.taxRate) || 0) / 100);
    }
    return { untaxed, tax, total: untaxed + tax };
  }, [lines]);

  const handleCreate = async () => {
    setErrorMsg(null);
    if (!partnerId) {
      setErrorMsg('Vui lòng chọn Nhà cung cấp.');
      return;
    }
    const validLines = lines.filter(
      (l) => l.productId && l.description.trim() && l.quantity > 0,
    );
    if (validLines.length === 0) {
      setErrorMsg('Cần ít nhất 1 dòng sản phẩm hợp lệ.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiFetch<PurchaseOrderDto>('/purchase/orders', {
        method: 'POST',
        body: JSON.stringify({
          partnerId,
          expectedDate: expectedDate
            ? new Date(`${expectedDate}T00:00:00.000Z`).toISOString()
            : null,
          note: note.trim() || null,
          lines: validLines.map((l) => ({
            productId: l.productId,
            description: l.description.trim(),
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice) || 0,
            taxRate: Number(l.taxRate) || 0,
          })),
        }),
      });
      await loadAll();
      setCreating(false);
      setSelectedId(created.id);
      setNoticeMsg(`Đã tạo Yêu cầu báo giá ${created.code}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo đơn mua hàng.',
      );
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (
    endpoint: string,
    successText: string,
  ) => {
    if (!selectedOrder) return;
    setSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await apiFetch(`/purchase/orders/${selectedOrder.id}/${endpoint}`, {
        method: 'POST',
      });
      await loadAll();
      const refreshedMatch = await apiFetch<ThreeWayMatchDto>(
        `/purchase/orders/${selectedOrder.id}/three-way-match`,
      ).catch(() => null);
      setMatchData(refreshedMatch);
      setNoticeMsg(successText);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Thao tác thất bại.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<PurchaseOrderDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã đơn',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      {
        id: 'partner',
        header: 'Nhà cung cấp',
        cell: ({ row }) => partnerMap.get(row.original.partnerId) || '—',
      },
      {
        accessorKey: 'orderDate',
        header: 'Ngày đặt',
        cell: ({ row }) => formatDate(row.original.orderDate),
      },
      {
        accessorKey: 'amountTotal',
        header: 'Tổng cộng',
        cell: ({ row }) => (
          <span className="font-semibold">
            {formatMoney(row.original.amountTotal)}
          </span>
        ),
      },
      {
        id: 'docs',
        header: 'Kho / Hóa đơn',
        cell: ({ row }) => (
          <span className="text-xs text-slate-600">
            {row.original.pickingCount} nhập · {row.original.billCount} HĐ
          </span>
        ),
      },
      {
        accessorKey: 'state',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const st = row.original.state;
          const cls =
            st === 'purchase' || st === 'done'
              ? 'bg-emerald-100 text-emerald-800'
              : st === 'sent'
                ? 'bg-sky-100 text-sky-800'
                : st === 'cancel'
                  ? 'bg-rose-100 text-rose-700'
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
    ],
    [partnerMap],
  );

  const isFormOpen = creating || Boolean(selectedOrder);

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  {
                    label: 'Đơn mua hàng',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo RFQ mới' },
                ]
              : selectedOrder
                ? [
                    {
                      label: 'Đơn mua hàng',
                      onClick: () => setSelectedId(null),
                    },
                    { label: selectedOrder.code },
                  ]
                : [{ label: 'Đơn mua hàng (Purchase)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setSelectedId(null);
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setPartnerId(vendors[0]?.id || '');
            setNote('');
            const firstProd = products[0];
            setLines([
              {
                productId: firstProd?.id || '',
                description: firstProd?.name || '',
                quantity: 1,
                unitPrice: firstProd?.standardCost || 0,
                taxRate: 10,
              },
            ]);
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          filters={[
            { id: 'rfq', label: 'RFQ Nháp' },
            { id: 'sent', label: 'Đã gửi NCC' },
            { id: 'purchase', label: 'Đơn mua hàng' },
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
            title="Tạo Yêu cầu báo giá (RFQ)"
            subtitle="Sau khi xác nhận sẽ tự động tạo Phiếu nhập kho (IN)"
            statuses={[
              { id: 'rfq', label: 'RFQ' },
              { id: 'sent', label: 'Đã gửi' },
              { id: 'purchase', label: 'Đơn mua' },
            ]}
            activeStatus="rfq"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu RFQ',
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
                    <option value="">-- Chọn nhà cung cấp --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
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
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Ngày giao hàng dự kiến
                  </label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div className="rounded-lg bg-slate-50 p-3 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Tiền hàng:</span>
                    <span>{formatMoney(draftTotals.untaxed)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Thuế VAT:</span>
                    <span>{formatMoney(draftTotals.tax)}</span>
                  </div>
                  <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-bold text-[#714b67]">
                    <span>Tổng cộng:</span>
                    <span>{formatMoney(draftTotals.total)}</span>
                  </div>
                </div>
              </div>
            }
            tabs={[
              {
                id: 'lines',
                label: 'Chi tiết sản phẩm đặt mua',
                content: (
                  <div className="space-y-3">
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Sản phẩm</th>
                            <th className="px-3 py-2">SL</th>
                            <th className="px-3 py-2">Đơn giá mua</th>
                            <th className="px-3 py-2">Thuế %</th>
                            <th className="w-10 px-2 py-2" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {lines.map((line, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2">
                                <select
                                  value={line.productId}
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
                                              description: p?.name || '',
                                              unitPrice: p?.standardCost ?? 0,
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
                                  min={1}
                                  value={line.quantity}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              quantity: Number(e.target.value),
                                            }
                                          : row,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-slate-300 px-2 py-1 text-sm"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={line.unitPrice}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              unitPrice: Number(e.target.value),
                                            }
                                          : row,
                                      ),
                                    )
                                  }
                                  className="w-32 rounded border border-slate-300 px-2 py-1 text-sm"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={line.taxRate}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              taxRate: Number(e.target.value),
                                            }
                                          : row,
                                      ),
                                    )
                                  }
                                  className="w-20 rounded border border-slate-300 px-2 py-1 text-sm"
                                />
                              </td>
                              <td className="px-2 py-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLines((prev) =>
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
                        setLines((prev) => [
                          ...prev,
                          {
                            productId: '',
                            description: '',
                            quantity: 1,
                            unitPrice: 0,
                            taxRate: 10,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#714b67]/30 px-3 py-1.5 text-xs font-medium text-[#714b67] hover:bg-[#714b67]/5"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm sản phẩm
                    </button>
                  </div>
                ),
              },
            ]}
          />
        ) : selectedOrder ? (
          <FormViewShell
            title={selectedOrder.code}
            subtitle={`NCC: ${partnerMap.get(selectedOrder.partnerId) || '—'}`}
            statuses={[
              { id: 'rfq', label: 'RFQ' },
              { id: 'sent', label: 'Đã gửi' },
              { id: 'purchase', label: 'Đơn mua' },
              { id: 'done', label: 'Hoàn tất' },
            ]}
            activeStatus={selectedOrder.state}
            smartButtons={[
              {
                label: 'Phiếu nhập kho',
                value: selectedOrder.pickingCount,
                icon: <Truck className="h-4 w-4 text-[#714b67]" />,
                onClick: () =>
                  router.push(
                    `/inventory?sourceModel=purchase.order&sourceId=${selectedOrder.id}`,
                  ),
              },
              {
                label: 'Hóa đơn mua',
                value: selectedOrder.billCount,
                icon: <FileText className="h-4 w-4 text-[#714b67]" />,
                onClick: () =>
                  router.push(
                    `/invoicing?sourceModel=purchase.order&sourceId=${selectedOrder.id}`,
                  ),
              },
            ]}
            actions={[
              ...(selectedOrder.state === 'rfq'
                ? [
                    {
                      label: 'Gửi RFQ cho NCC',
                      disabled: saving,
                      onClick: () =>
                        void runAction('send', 'Đã chuyển trạng thái sang Đã gửi NCC.'),
                    },
                  ]
                : []),
              ...(selectedOrder.state === 'rfq' ||
              selectedOrder.state === 'sent'
                ? [
                    {
                      label: saving
                        ? 'Đang xác nhận...'
                        : 'Xác nhận đơn mua (Tạo phiếu nhập)',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () =>
                        void runAction(
                          'confirm',
                          'Đã xác nhận PO và tự động sinh Phiếu nhập kho (IN)!',
                        ),
                    },
                  ]
                : []),
              ...(selectedOrder.state === 'purchase' ||
              selectedOrder.state === 'done'
                ? [
                    {
                      label: 'Tạo Hóa đơn mua (Vendor Bill)',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () =>
                        void runAction(
                          'create-bill',
                          'Đã tạo Hóa đơn mua hàng (Vendor Bill) trong phân hệ Hóa đơn!',
                        ),
                    },
                  ]
                : []),
              ...(selectedOrder.state !== 'cancel' &&
              selectedOrder.state !== 'done'
                ? [
                    {
                      label: 'Hủy đơn',
                      variant: 'danger' as const,
                      disabled: saving,
                      onClick: () =>
                        void runAction('cancel', 'Đã hủy đơn mua hàng.'),
                    },
                  ]
                : []),
              {
                label: 'Quay lại',
                onClick: () => setSelectedId(null),
              },
            ]}
            leftFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Nhà cung cấp:</dt>
                  <dd className="font-semibold">
                    {partnerMap.get(selectedOrder.partnerId) || '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Ngày đặt hàng:</dt>
                  <dd>{formatDate(selectedOrder.orderDate)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Ngày giao dự kiến:</dt>
                  <dd>{formatDate(selectedOrder.expectedDate)}</dd>
                </div>
              </dl>
            }
            rightFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Tiền hàng:</dt>
                  <dd>{formatMoney(selectedOrder.amountUntaxed)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Thuế VAT:</dt>
                  <dd>{formatMoney(selectedOrder.amountTax)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold text-[#714b67]">
                  <dt>Tổng thanh toán:</dt>
                  <dd>{formatMoney(selectedOrder.amountTotal)}</dd>
                </div>
              </dl>
            }
            tabs={[
              {
                id: 'lines',
                label: `Chi tiết (${selectedOrder.lines.length})`,
                content: (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Sản phẩm</th>
                          <th className="px-3 py-2 text-right">SL đặt</th>
                          <th className="px-3 py-2 text-right">Đã nhận</th>
                          <th className="px-3 py-2 text-right">Đã lập HĐ</th>
                          <th className="px-3 py-2 text-right">Đơn giá</th>
                          <th className="px-3 py-2 text-right">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedOrder.lines.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 font-medium">
                              {l.description}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {l.quantity}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-emerald-700">
                              {l.receivedQty}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-sky-700">
                              {l.billedQty}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatMoney(l.unitPrice)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {formatMoney(l.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ),
              },
              {
                id: 'three_way',
                label: 'Đối chiếu 3 chiều (PO ↔ Kho ↔ HĐ)',
                content: matchData ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                      <span className="font-medium text-slate-700">
                        Kết luận đối chiếu 3 chiều:
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                          matchData.overallStatus === 'matched'
                            ? 'bg-emerald-100 text-emerald-800'
                            : matchData.overallStatus === 'discrepancy'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {matchData.overallStatus === 'matched'
                          ? 'Khớp hoàn toàn 100%'
                          : matchData.overallStatus === 'discrepancy'
                            ? 'Có sai lệch cần kiểm tra'
                            : 'Đang thực hiện (Một phần)'}
                      </span>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Sản phẩm</th>
                            <th className="px-3 py-2 text-right">
                              1. SL đặt (PO)
                            </th>
                            <th className="px-3 py-2 text-right">
                              2. SL nhập (Kho)
                            </th>
                            <th className="px-3 py-2 text-right">
                              3. SL hóa đơn (Bill)
                            </th>
                            <th className="px-3 py-2">Trạng thái khớp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {matchData.lines.map((ml) => {
                            const meta =
                              MATCH_STATUS_META[ml.status] ||
                              MATCH_STATUS_META.waiting_receipt;
                            return (
                              <tr key={ml.lineId}>
                                <td className="px-3 py-2 font-medium">
                                  {ml.description}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {ml.orderedQty}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                                  {ml.receivedQty}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-sky-700">
                                  {ml.billedQty}
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${meta.badge}`}
                                  >
                                    {meta.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="py-4 text-sm text-slate-500">
                    Đang tải đối chiếu 3 chiều...
                  </div>
                ),
              },
            ]}
            chatter={{
              resModel: 'purchase.order',
              resId: selectedOrder.id,
            }}
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải đơn mua hàng...
              </div>
            ) : (
              <DataListView
                data={filteredOrders}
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

export default function PurchasePage() {
  return (
    <Suspense
      fallback={
        <ProtectedShell>
          <div className="p-8 text-sm text-slate-500">Đang tải mua hàng...</div>
        </ProtectedShell>
      }
    >
      <PurchaseOrdersContent />
    </Suspense>
  );
}
