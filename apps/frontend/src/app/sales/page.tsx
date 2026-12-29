'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  PartnerDto,
  PaymentTermDto,
  ProductTemplateDto,
  SaleOrderDto,
  SaleOrderState,
  TaxDto,
} from '@erp/shared';
import { COMPANY_HEADER_DISPLAY } from '@erp/shared';
import { ExternalLink, FileText, Plus, Target, Trash2, Truck } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError, getStoredTokens } from '@/lib/api-client';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const STATE_LABELS: Record<SaleOrderState, string> = {
  draft: 'Báo giá',
  sent: 'Đã gửi',
  sale: 'Đơn bán',
  done: 'Đã khóa',
  cancel: 'Đã hủy',
};

function formatVnd(v: number): string {
  return `${Math.round(v).toLocaleString('vi-VN')} ₫`;
}

interface EditableLine {
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
}

function SalesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<SaleOrderDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTermDto[]>([]);
  const [saleTaxes, setSaleTaxes] = useState<TaxDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selected, setSelected] = useState<SaleOrderDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    partnerId: '',
    opportunityId: '',
    paymentTermId: '',
    validityDate: '',
    note: '',
  });
  const [lines, setLines] = useState<EditableLine[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const oppFilter = searchParams.get('opportunityId');
      const [ordList, partList, prodList, ptList, taxList] = await Promise.all([
        apiFetch<SaleOrderDto[]>(
          `/sales/orders${oppFilter ? `?opportunityId=${oppFilter}` : ''}`,
        ),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
        apiFetch<PaymentTermDto[]>('/sales/payment-terms').catch(() => []),
        apiFetch<TaxDto[]>('/settings/taxes').catch(() => []),
      ]);
      setOrders(ordList);
      setPartners(partList);
      setProducts(prodList);
      setPaymentTerms(ptList);
      setSaleTaxes(taxList.filter((t) => t.type === 'sale' && !t.isArchived));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không tải được đơn bán hàng.',
      );
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Auto-open new quotation if navigated from CRM
  useEffect(() => {
    if (searchParams.get('new') === '1' && !creating && !selected) {
      setCreating(true);
      setForm({
        partnerId: searchParams.get('partnerId') || '',
        opportunityId: searchParams.get('opportunityId') || '',
        paymentTermId: '',
        validityDate: '',
        note: '',
      });
      setLines([
        {
          productId: '',
          description: '',
          quantity: 1,
          unitPrice: 0,
          discountPercent: 0,
          taxRate: 10,
        },
      ]);
    }
  }, [searchParams, creating, selected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (activeFilters.length > 0 && !activeFilters.includes(o.state)) {
        return false;
      }
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        (o.partnerName ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, search, activeFilters]);

  const totals = useMemo(() => {
    let untaxed = 0;
    let tax = 0;
    for (const l of lines) {
      const sub = Math.round(
        l.quantity * l.unitPrice * (1 - l.discountPercent / 100),
      );
      const t = Math.round((sub * l.taxRate) / 100);
      untaxed += sub;
      tax += t;
    }
    return { untaxed, tax, total: untaxed + tax };
  }, [lines]);

  const openNew = () => {
    setSelected(null);
    setCreating(true);
    setError(null);
    setNotice(null);
    setForm({
      partnerId: partners[0]?.id ?? '',
      opportunityId: '',
      paymentTermId: paymentTerms[0]?.id ?? '',
      validityDate: '',
      note: '',
    });
    setLines([
      {
        productId: '',
        description: '',
        quantity: 1,
        unitPrice: 0,
        discountPercent: 0,
        taxRate: 10,
      },
    ]);
  };

  const openEdit = (o: SaleOrderDto) => {
    setCreating(false);
    setSelected(o);
    setError(null);
    setNotice(null);
    setForm({
      partnerId: o.partnerId,
      opportunityId: o.opportunityId ?? '',
      paymentTermId: o.paymentTermId ?? '',
      validityDate: o.validityDate ? o.validityDate.slice(0, 10) : '',
      note: o.note ?? '',
    });
    setLines(
      o.lines.map((l) => ({
        productId: l.productId ?? '',
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        taxRate: l.taxRate,
      })),
    );
  };

  const handleProductPick = (idx: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    const defaultTaxRate = prod
      ? prod.defaultTaxIds.reduce((sum, tid) => {
          const found = saleTaxes.find((t) => t.id === tid);
          return sum + (found ? found.rate : 0);
        }, 0)
      : 10;

    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              productId: prodId,
              description: prod ? prod.name : l.description,
              unitPrice: prod ? prod.listPrice : l.unitPrice,
              taxRate: prod && prod.defaultTaxIds.length > 0 ? defaultTaxRate : l.taxRate,
            }
          : l,
      ),
    );
  };

  const handleSave = async () => {
    setError(null);
    setNotice(null);
    if (!form.partnerId) {
      setError('Vui lòng chọn khách hàng.');
      return;
    }
    const validLines = lines.filter((l) => l.description.trim().length > 0);
    if (validLines.length === 0) {
      setError('Đơn hàng cần ít nhất 1 dòng sản phẩm/dịch vụ.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        partnerId: form.partnerId,
        opportunityId: form.opportunityId || null,
        paymentTermId: form.paymentTermId || null,
        validityDate: form.validityDate
          ? new Date(form.validityDate).toISOString()
          : null,
        note: form.note.trim() || null,
        lines: validLines.map((l) => ({
          productId: l.productId || null,
          description: l.description.trim(),
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          discountPercent: Number(l.discountPercent),
          taxRate: Number(l.taxRate),
        })),
      };

      if (selected) {
        const updated = await apiFetch<SaleOrderDto>(
          `/sales/orders/${selected.id}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
        );
        setSelected(updated);
      } else {
        const created = await apiFetch<SaleOrderDto>('/sales/orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setCreating(false);
        setSelected(created);
      }
      setNotice('Đã lưu đơn hàng.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lưu đơn hàng thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (action: 'send' | 'confirm' | 'lock' | 'cancel') => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiFetch<SaleOrderDto>(
        `/sales/orders/${selected.id}/${action}`,
        { method: 'POST' },
      );
      setSelected(updated);
      setNotice(`Đã chuyển trạng thái sang "${STATE_LABELS[updated.state]}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Thao tác thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!selected) return;
    const { accessToken, activeCompanyId } = getStoredTokens();
    const res = await fetch(`${API_BASE}/sales/orders/${selected.id}/pdf`, {
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(activeCompanyId ? { [COMPANY_HEADER_DISPLAY]: activeCompanyId } : {}),
      },
    });
    if (!res.ok) {
      setError('Không thể xuất PDF báo giá.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  const columns: ColumnDef<SaleOrderDto, unknown>[] = [
    {
      accessorKey: 'code',
      header: 'Mã đơn',
      cell: ({ row }) => (
        <span className="font-mono font-semibold text-[#714b67]">
          {row.original.code}
        </span>
      ),
    },
    { accessorKey: 'partnerName', header: 'Khách hàng' },
    {
      accessorKey: 'orderDate',
      header: 'Ngày lập',
      cell: ({ row }) =>
        new Date(row.original.orderDate).toLocaleDateString('vi-VN'),
    },
    {
      accessorKey: 'amountTotal',
      header: 'Tổng tiền',
      cell: ({ row }) => (
        <span className="font-semibold">
          {formatVnd(row.original.amountTotal)}
        </span>
      ),
    },
    {
      accessorKey: 'state',
      header: 'Trạng thái',
      cell: ({ row }) => {
        const s = row.original.state;
        const cls =
          s === 'sale' || s === 'done'
            ? 'bg-emerald-50 text-emerald-700'
            : s === 'cancel'
              ? 'bg-rose-50 text-rose-700'
              : 'bg-amber-50 text-amber-700';
        return (
          <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${cls}`}>
            {STATE_LABELS[s]}
          </span>
        );
      },
    },
  ];

  const isFormOpen = creating || selected !== null;
  const isEditable =
    creating || selected?.state === 'draft' || selected?.state === 'sent';

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbs={[
          {
            label: 'Đơn bán hàng',
            onClick: () => {
              setSelected(null);
              setCreating(false);
            },
          },
          ...(isFormOpen
            ? [{ label: selected ? selected.code : 'Báo giá mới' }]
            : []),
        ]}
        newLabel="Mới"
        onNew={openNew}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'draft', label: 'Báo giá' },
          { id: 'sent', label: 'Đã gửi' },
          { id: 'sale', label: 'Đơn bán' },
          { id: 'done', label: 'Đã khóa' },
          { id: 'cancel', label: 'Đã hủy' },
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

      {error && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {error}
        </div>
      )}
      {notice && (
        <div className="w-full border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 sm:px-6">
          {notice}
        </div>
      )}

      {isFormOpen ? (
        <FormViewShell
          title={selected ? selected.code : 'Báo giá mới'}
          subtitle={
            selected?.signedBy
              ? `Khách đã ký online: ${selected.signedBy}`
              : 'Sales Order'
          }
          statuses={[
            { id: 'draft', label: 'Báo giá' },
            { id: 'sent', label: 'Đã gửi' },
            { id: 'sale', label: 'Đơn bán' },
            { id: 'done', label: 'Đã khóa' },
          ]}
          activeStatus={selected?.state ?? 'draft'}
          smartButtons={[
            ...(selected?.opportunityId
              ? [
                  {
                    label: 'Cơ hội CRM',
                    value: 'Xem',
                    icon: <Target className="h-4 w-4 text-[#714b67]" />,
                    onClick: () => router.push('/crm'),
                  },
                ]
              : []),
            ...(selected && (selected.state === 'sale' || selected.state === 'done')
              ? [
                  {
                    label: 'Phiếu xuất kho',
                    value: 'Xem',
                    icon: <Truck className="h-4 w-4 text-[#714b67]" />,
                    onClick: () =>
                      router.push(
                        `/inventory?sourceModel=sale.order&sourceId=${selected.id}`,
                      ),
                  },
                  {
                    label: 'Hóa đơn',
                    value: 'Xem',
                    icon: <FileText className="h-4 w-4 text-[#714b67]" />,
                    onClick: () =>
                      router.push(
                        `/invoicing?sourceModel=sale.order&sourceId=${selected.id}`,
                      ),
                  },
                ]
              : []),
          ]}
          actions={[
            ...(selected && (selected.state === 'sale' || selected.state === 'done')
              ? [
                  {
                    label: 'Tạo hóa đơn',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => {
                      setSaving(true);
                      setError(null);
                      void apiFetch<{ id: string }>(
                        `/invoicing/from-sale-order/${selected.id}`,
                        { method: 'POST' },
                      )
                        .then((inv) => router.push(`/invoicing?id=${inv.id}`))
                        .catch((err) =>
                          setError(
                            err instanceof ApiError
                              ? err.message
                              : 'Không thể tạo hóa đơn.',
                          ),
                        )
                        .finally(() => setSaving(false));
                    },
                  },
                ]
              : []),
            ...(isEditable
              ? [
                  {
                    label: saving ? 'Đang lưu...' : 'Lưu',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void handleSave(),
                  },
                ]
              : []),
            ...(selected?.state === 'draft'
              ? [
                  {
                    label: 'Gửi báo giá',
                    variant: 'secondary' as const,
                    disabled: saving,
                    onClick: () => void runAction('send'),
                  },
                ]
              : []),
            ...(selected &&
            (selected.state === 'draft' || selected.state === 'sent')
              ? [
                  {
                    label: 'Xác nhận đơn bán',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction('confirm'),
                  },
                ]
              : []),
            ...(selected?.state === 'sale'
              ? [
                  {
                    label: 'Khóa đơn',
                    variant: 'secondary' as const,
                    disabled: saving,
                    onClick: () => void runAction('lock'),
                  },
                ]
              : []),
            ...(selected
              ? [
                  {
                    label: 'Xuất PDF',
                    variant: 'secondary' as const,
                    onClick: () => void handleDownloadPdf(),
                  },
                  {
                    label: 'Portal khách hàng',
                    variant: 'secondary' as const,
                    onClick: () =>
                      window.open(`/sales/portal/${selected.portalToken}`, '_blank'),
                  },
                ]
              : []),
            ...(selected &&
            selected.state !== 'done' &&
            selected.state !== 'cancel'
              ? [
                  {
                    label: 'Hủy',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void runAction('cancel'),
                  },
                ]
              : []),
            {
              label: 'Quay lại',
              variant: 'secondary',
              onClick: () => {
                setSelected(null);
                setCreating(false);
              },
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Khách hàng *
                </label>
                <select
                  disabled={!isEditable}
                  value={form.partnerId}
                  onChange={(e) =>
                    setForm({ ...form, partnerId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
                >
                  <option value="">-- Chọn khách hàng --</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Điều khoản thanh toán
                </label>
                <select
                  disabled={!isEditable}
                  value={form.paymentTermId}
                  onChange={(e) =>
                    setForm({ ...form, paymentTermId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
                >
                  <option value="">-- Mặc định --</option>
                  {paymentTerms.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.name} ({pt.days} ngày)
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
                  Hiệu lực báo giá đến ngày
                </label>
                <input
                  type="date"
                  disabled={!isEditable}
                  value={form.validityDate}
                  onChange={(e) =>
                    setForm({ ...form, validityDate: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
                />
              </div>
              {selected && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <div className="font-medium text-slate-700">
                    Link Portal khách hàng:
                  </div>
                  <a
                    href={`/sales/portal/${selected.portalToken}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[#714b67] hover:underline"
                  >
                    /sales/portal/{selected.portalToken.slice(0, 12)}...
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          }
          tabs={[
            {
              id: 'lines',
              label: 'Chi tiết dòng hàng',
              content: (
                <div className="space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-2">Sản phẩm</th>
                          <th className="py-2 pr-2">Mô tả</th>
                          <th className="w-20 py-2 pr-2">SL</th>
                          <th className="w-28 py-2 pr-2">Đơn giá</th>
                          <th className="w-16 py-2 pr-2">CK%</th>
                          <th className="w-16 py-2 pr-2">VAT%</th>
                          <th className="w-28 py-2 text-right">Thành tiền</th>
                          {isEditable && <th className="w-8" />}
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((l, idx) => {
                          const sub = Math.round(
                            l.quantity *
                              l.unitPrice *
                              (1 - l.discountPercent / 100),
                          );
                          const lineTotal = sub + Math.round((sub * l.taxRate) / 100);
                          return (
                            <tr key={idx} className="border-b border-slate-100">
                              <td className="py-1.5 pr-2">
                                <select
                                  disabled={!isEditable}
                                  value={l.productId}
                                  onChange={(e) =>
                                    handleProductPick(idx, e.target.value)
                                  }
                                  className="w-40 rounded border border-slate-300 px-2 py-1 text-xs"
                                >
                                  <option value="">-- Tự nhập --</option>
                                  {products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-1.5 pr-2">
                                <input
                                  disabled={!isEditable}
                                  value={l.description}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x, i) =>
                                        i === idx
                                          ? { ...x, description: e.target.value }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="w-full min-w-[140px] rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="py-1.5 pr-2">
                                <input
                                  type="number"
                                  min={1}
                                  disabled={!isEditable}
                                  value={l.quantity}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x, i) =>
                                        i === idx
                                          ? {
                                              ...x,
                                              quantity: Math.max(
                                                1,
                                                Number(e.target.value),
                                              ),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="py-1.5 pr-2">
                                <input
                                  type="number"
                                  min={0}
                                  disabled={!isEditable}
                                  value={l.unitPrice}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x, i) =>
                                        i === idx
                                          ? {
                                              ...x,
                                              unitPrice: Math.max(
                                                0,
                                                Number(e.target.value),
                                              ),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="py-1.5 pr-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  disabled={!isEditable}
                                  value={l.discountPercent}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x, i) =>
                                        i === idx
                                          ? {
                                              ...x,
                                              discountPercent: Number(
                                                e.target.value,
                                              ),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="py-1.5 pr-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  disabled={!isEditable}
                                  value={l.taxRate}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x, i) =>
                                        i === idx
                                          ? {
                                              ...x,
                                              taxRate: Number(e.target.value),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="py-1.5 text-right font-semibold">
                                {formatVnd(lineTotal)}
                              </td>
                              {isEditable && (
                                <td className="py-1.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLines((prev) =>
                                        prev.filter((_, i) => i !== idx),
                                      )
                                    }
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {isEditable && (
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
                            discountPercent: 0,
                            taxRate: 10,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#714b67] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm dòng sản phẩm
                    </button>
                  )}

                  <div className="ml-auto max-w-xs space-y-1 border-t border-slate-200 pt-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tổng trước thuế:</span>
                      <span>{formatVnd(totals.untaxed)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Thuế VAT:</span>
                      <span>{formatVnd(totals.tax)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-[#714b67]">
                      <span>Tổng thanh toán:</span>
                      <span>{formatVnd(totals.total)}</span>
                    </div>
                  </div>
                </div>
              ),
            },
            {
              id: 'note',
              label: 'Ghi chú',
              content: (
                <textarea
                  rows={3}
                  disabled={!isEditable}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-sm"
                />
              ),
            },
          ]}
          chatter={
            selected ? { resModel: 'sale.order', resId: selected.id } : undefined
          }
        />
      ) : loading ? (
        <div className="p-6 text-sm text-slate-500">Đang tải đơn bán hàng...</div>
      ) : (
        <div className="p-4 sm:p-6">
          <DataListView
            data={filtered}
            columns={columns}
            enableCsvExport
            csvFileName="sales-orders.csv"
            onRowClick={openEdit}
          />
        </div>
      )}
    </ProtectedShell>
  );
}

export default function SalesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Đang tải...</div>}>
      <SalesContent />
    </Suspense>
  );
}
