'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  AccountJournalDto,
  AccountMoveDto,
  AccountMoveState,
  AccountMoveType,
  PartnerDto,
  PaymentState,
  ProductTemplateDto,
} from '@erp/shared';
import { AlertTriangle, Plus, Trash2, X } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const MOVE_TYPE_LABELS: Record<AccountMoveType, string> = {
  out_invoice: 'Hóa đơn bán',
  in_invoice: 'Hóa đơn mua',
  out_refund: 'Ghi có bán',
  in_refund: 'Ghi có mua',
  entry: 'Bút toán',
};

const STATE_LABELS: Record<AccountMoveState, string> = {
  draft: 'Nháp',
  posted: 'Đã đăng',
  cancel: 'Đã hủy',
};

const PAY_STATE_LABELS: Record<PaymentState, string> = {
  not_paid: 'Chưa thanh toán',
  partial: 'Thanh toán 1 phần',
  paid: 'Đã thanh toán',
  in_payment: 'Đang thanh toán',
};

const PAY_STATE_BADGE: Record<PaymentState, string> = {
  not_paid: 'bg-amber-100 text-amber-800',
  partial: 'bg-sky-100 text-sky-800',
  paid: 'bg-emerald-100 text-emerald-800',
  in_payment: 'bg-indigo-100 text-indigo-800',
};

interface DraftLine {
  productId: string;
  name: string;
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

function InvoicingContent() {
  const searchParams = useSearchParams();
  const [moves, setMoves] = useState<AccountMoveDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [journals, setJournals] = useState<AccountJournalDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Create form
  const [moveType, setMoveType] = useState<'out_invoice' | 'in_invoice'>('out_invoice');
  const [partnerId, setPartnerId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() =>
    new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
  );
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: '', name: '', quantity: 1, unitPrice: 0, taxRate: 10 },
  ]);

  // Payment modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payJournalId, setPayJournalId] = useState('');
  const [payRef, setPayRef] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const sourceModel = searchParams.get('sourceModel');
      const sourceId = searchParams.get('sourceId');
      const qs = new URLSearchParams();
      if (sourceModel) qs.set('sourceModel', sourceModel);
      if (sourceId) qs.set('sourceId', sourceId);
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';

      const [invList, partList, prodList, jnlList] = await Promise.all([
        apiFetch<AccountMoveDto[]>(`/invoicing/moves${queryStr}`),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
        apiFetch<AccountJournalDto[]>('/accounting/journals').catch(() => []),
      ]);
      setMoves(invList);
      setPartners(partList);
      setProducts(prodList);
      setJournals(jnlList);

      const openId = searchParams.get('id');
      if (openId) setSelectedId(openId);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được danh sách hóa đơn.',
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

  const selected = useMemo(
    () => moves.find((m) => m.id === selectedId) ?? null,
    [moves, selectedId],
  );

  const payJournals = useMemo(
    () => journals.filter((j) => j.journalType === 'bank' || j.journalType === 'cash'),
    [journals],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return moves.filter((m) => {
      if (activeFilters.length > 0) {
        const match = activeFilters.some(
          (f) =>
            m.moveType === f ||
            m.state === f ||
            m.paymentState === f ||
            (f === 'overdue' && m.isOverdue),
        );
        if (!match) return false;
      }
      if (!q) return true;
      const pName = (m.partnerId ? partnerMap.get(m.partnerId) || '' : '').toLowerCase();
      return (
        m.code.toLowerCase().includes(q) ||
        (m.ref || '').toLowerCase().includes(q) ||
        pName.includes(q)
      );
    });
  }, [moves, activeFilters, search, partnerMap]);

  const isFormOpen = creating || !!selected;

  const openNew = () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSelectedId(null);
    setCreating(true);
    setMoveType('out_invoice');
    setPartnerId(partners[0]?.id ?? '');
    setRef('');
    setNote('');
    setLines([{ productId: '', name: '', quantity: 1, unitPrice: 0, taxRate: 10 }]);
  };

  const handleProductPick = (idx: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              productId: prodId,
              name: prod ? prod.name : l.name,
              unitPrice: prod ? prod.listPrice : l.unitPrice,
            }
          : l,
      ),
    );
  };

  const draftTotals = useMemo(() => {
    let untaxed = 0;
    let tax = 0;
    for (const l of lines) {
      const sub = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
      untaxed += sub;
      tax += (sub * (Number(l.taxRate) || 0)) / 100;
    }
    return { untaxed, tax, total: untaxed + tax };
  }, [lines]);

  const handleCreate = async () => {
    setErrorMsg(null);
    if (!partnerId) {
      setErrorMsg('Vui lòng chọn đối tác / khách hàng.');
      return;
    }
    const validLines = lines
      .filter((l) => l.name.trim())
      .map((l) => ({
        productId: l.productId || null,
        name: l.name.trim(),
        quantity: Number(l.quantity) || 1,
        unitPrice: Number(l.unitPrice) || 0,
        taxRate: Number(l.taxRate) || 0,
      }));
    if (validLines.length === 0) {
      setErrorMsg('Hóa đơn cần ít nhất 1 dòng hàng hóa/dịch vụ.');
      return;
    }

    setSaving(true);
    try {
      const created = await apiFetch<AccountMoveDto>('/invoicing/moves', {
        method: 'POST',
        body: JSON.stringify({
          moveType,
          partnerId,
          invoiceDate: new Date(`${invoiceDate}T00:00:00.000Z`).toISOString(),
          dueDate: dueDate
            ? new Date(`${dueDate}T00:00:00.000Z`).toISOString()
            : null,
          ref: ref.trim() || null,
          note: note.trim() || null,
          lines: validLines,
          customFields: {},
        }),
      });
      setCreating(false);
      setSelectedId(created.id);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tạo hóa đơn.');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (id: string, action: 'post' | 'cancel' | 'reverse') => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSaving(true);
    try {
      if (action === 'reverse') {
        const rev = await apiFetch<AccountMoveDto>(`/accounting/moves/${id}/reverse`, {
          method: 'POST',
        });
        setNoticeMsg(`Đã tạo bút toán ghi có/đảo: ${rev.code}.`);
      } else {
        await apiFetch<AccountMoveDto>(`/invoicing/moves/${id}/${action}`, {
          method: 'POST',
        });
      }
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Thao tác thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleRegisterPayment = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      await apiFetch(`/invoicing/moves/${selected.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          journalId: payJournalId || undefined,
          ref: payRef.trim() || selected.code,
        }),
      });
      setShowPayModal(false);
      setNoticeMsg(`Đã ghi nhận thanh toán ${formatMoney(payAmount)}.`);
      await loadAll();
    } catch (err) {
      setShowPayModal(false);
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Ghi nhận thanh toán thất bại.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<AccountMoveDto>[] = [
    {
      accessorKey: 'code',
      header: 'Số hóa đơn',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-[#714b67]">{row.original.code}</span>
          {row.original.isOverdue && (
            <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
              <AlertTriangle className="h-3 w-3" /> Quá hạn
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'moveType',
      header: 'Loại',
      cell: ({ row }) => MOVE_TYPE_LABELS[row.original.moveType],
    },
    {
      id: 'partner',
      header: 'Đối tác',
      cell: ({ row }) =>
        (row.original.partnerId && partnerMap.get(row.original.partnerId)) || '—',
    },
    {
      accessorKey: 'invoiceDate',
      header: 'Ngày HĐ',
      cell: ({ row }) => formatDate(row.original.invoiceDate),
    },
    {
      accessorKey: 'dueDate',
      header: 'Hạn thanh toán',
      cell: ({ row }) => formatDate(row.original.dueDate),
    },
    {
      accessorKey: 'amountTotal',
      header: 'Tổng tiền',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(row.original.amountTotal)}
        </span>
      ),
    },
    {
      accessorKey: 'amountResidual',
      header: 'Còn phải thu/trả',
      cell: ({ row }) => (
        <span className="tabular-nums text-slate-700">
          {formatMoney(row.original.amountResidual)}
        </span>
      ),
    },
    {
      accessorKey: 'paymentState',
      header: 'Thanh toán',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${PAY_STATE_BADGE[row.original.paymentState]}`}
        >
          {PAY_STATE_LABELS[row.original.paymentState]}
        </span>
      ),
    },
    {
      accessorKey: 'state',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
          {STATE_LABELS[row.original.state]}
        </span>
      ),
    },
  ];

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbs={[
          {
            label: 'Hóa đơn',
            onClick: () => {
              setCreating(false);
              setSelectedId(null);
            },
          },
          ...(creating
            ? [{ label: 'Tạo mới' }]
            : selected
              ? [{ label: selected.code }]
              : []),
        ]}
        newLabel="Mới"
        onNew={openNew}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'out_invoice', label: 'Hóa đơn bán' },
          { id: 'in_invoice', label: 'Hóa đơn mua' },
          { id: 'draft', label: 'Nháp' },
          { id: 'posted', label: 'Đã đăng' },
          { id: 'not_paid', label: 'Chưa thanh toán' },
          { id: 'overdue', label: 'Quá hạn' },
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
          {errorMsg}
        </div>
      )}
      {noticeMsg && (
        <div className="w-full border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 sm:px-6">
          {noticeMsg}
        </div>
      )}

      {!isFormOpen ? (
        loading ? (
          <div className="p-6 text-sm text-slate-500">Đang tải hóa đơn...</div>
        ) : (
          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <DataListView
              data={filtered}
              columns={columns}
              enableCsvExport
              csvFileName="invoices.csv"
              onRowClick={(r) => {
                setErrorMsg(null);
                setCreating(false);
                setSelectedId(r.id);
              }}
            />
          </div>
        )
      ) : creating ? (
        <FormViewShell
          title="Tạo hóa đơn mới"
          subtitle="Tự động sinh bút toán kép Nợ = Có khi đăng hóa đơn"
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'posted', label: 'Đã đăng' },
          ]}
          activeStatus="draft"
          actions={[
            {
              label: saving ? 'Đang lưu...' : 'Lưu nháp',
              variant: 'primary',
              disabled: saving,
              onClick: () => void handleCreate(),
            },
            {
              label: 'Hủy bỏ',
              variant: 'secondary',
              onClick: () => setCreating(false),
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Loại hóa đơn
                </label>
                <select
                  value={moveType}
                  onChange={(e) =>
                    setMoveType(e.target.value as 'out_invoice' | 'in_invoice')
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="out_invoice">Hóa đơn bán hàng (Khách hàng)</option>
                  <option value="in_invoice">Hóa đơn mua hàng (Nhà cung cấp)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Đối tác *
                </label>
                <select
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Chọn đối tác --</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tham chiếu / Số chứng từ
                </label>
                <input
                  type="text"
                  value={ref}
                  onChange={(e) => setRef(e.target.value)}
                  placeholder="VD: SO/2026/0001 hoặc HD-NCC-01"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày hóa đơn
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Hạn thanh toán
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          }
          tabs={[
            {
              id: 'lines',
              label: 'Chi tiết hóa đơn',
              content: (
                <div className="space-y-3">
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Sản phẩm</th>
                          <th className="px-3 py-2">Mô tả *</th>
                          <th className="w-20 px-3 py-2 text-right">SL</th>
                          <th className="w-32 px-3 py-2 text-right">Đơn giá</th>
                          <th className="w-20 px-3 py-2 text-right">VAT %</th>
                          <th className="w-32 px-3 py-2 text-right">Thành tiền</th>
                          <th className="w-8 px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((l, idx) => (
                          <tr key={idx}>
                            <td className="px-2 py-1.5">
                              <select
                                value={l.productId}
                                onChange={(e) => handleProductPick(idx, e.target.value)}
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              >
                                <option value="">-- Tùy chọn --</option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={l.name}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx ? { ...x, name: e.target.value } : x,
                                    ),
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                min={1}
                                value={l.quantity}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, quantity: Number(e.target.value) }
                                        : x,
                                    ),
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                min={0}
                                value={l.unitPrice}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, unitPrice: Number(e.target.value) }
                                        : x,
                                    ),
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={l.taxRate}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, taxRate: Number(e.target.value) }
                                        : x,
                                    ),
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-3 py-1.5 text-right font-semibold tabular-nums">
                              {formatMoney(
                                (Number(l.quantity) || 0) *
                                  (Number(l.unitPrice) || 0) *
                                  (1 + (Number(l.taxRate) || 0) / 100),
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              {lines.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLines((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-start justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => [
                          ...prev,
                          {
                            productId: '',
                            name: '',
                            quantity: 1,
                            unitPrice: 0,
                            taxRate: 10,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#714b67] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm dòng
                    </button>
                    <div className="space-y-1 text-right text-xs">
                      <div>Trước thuế: {formatMoney(draftTotals.untaxed)}</div>
                      <div>Thuế VAT: {formatMoney(draftTotals.tax)}</div>
                      <div className="text-sm font-bold text-[#714b67]">
                        Tổng cộng: {formatMoney(draftTotals.total)}
                      </div>
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
        />
      ) : selected ? (
        <FormViewShell
          title={selected.code}
          subtitle={`${MOVE_TYPE_LABELS[selected.moveType]} • ${PAY_STATE_LABELS[selected.paymentState]}`}
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'posted', label: 'Đã đăng' },
            { id: 'cancel', label: 'Hủy' },
          ]}
          activeStatus={selected.state}
          chatter={{ resModel: 'account.move', resId: selected.id }}
          actions={[
            ...(selected.state === 'draft'
              ? [
                  {
                    label: 'Đăng hóa đơn (Post)',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'post'),
                  },
                  {
                    label: 'Hủy nháp',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'cancel'),
                  },
                ]
              : []),
            ...(selected.state === 'posted' && selected.amountResidual > 0
              ? [
                  {
                    label: 'Ghi nhận thanh toán',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => {
                      setPayAmount(selected.amountResidual);
                      setPayJournalId(payJournals[0]?.id ?? '');
                      setPayRef(selected.code);
                      setShowPayModal(true);
                    },
                  },
                ]
              : []),
            ...(selected.state === 'posted'
              ? [
                  {
                    label: 'Ghi có / Đảo bút toán',
                    variant: 'secondary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'reverse'),
                  },
                ]
              : []),
            {
              label: 'Quay lại',
              variant: 'secondary',
              onClick: () => setSelectedId(null),
            },
          ]}
          leftFields={
            <div className="space-y-2.5 text-xs">
              <div>
                <span className="text-slate-400">Đối tác: </span>
                <strong className="text-slate-900">
                  {(selected.partnerId && partnerMap.get(selected.partnerId)) || '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Sổ nhật ký: </span>
                <strong>{selected.journalName || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400">Tham chiếu: </span>
                <span>{selected.ref || '—'}</span>
              </div>
              {selected.note && (
                <div>
                  <span className="text-slate-400">Ghi chú: </span>
                  <span>{selected.note}</span>
                </div>
              )}
            </div>
          }
          rightFields={
            <div className="space-y-2.5 text-xs">
              <div>
                <span className="text-slate-400">Ngày hóa đơn: </span>
                <strong>{formatDate(selected.invoiceDate)}</strong>
              </div>
              <div>
                <span className="text-slate-400">Hạn thanh toán: </span>
                <strong className={selected.isOverdue ? 'text-rose-600' : ''}>
                  {formatDate(selected.dueDate)}
                  {selected.isOverdue ? ' (Quá hạn)' : ''}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Tổng tiền: </span>
                <strong className="text-sm text-[#714b67]">
                  {formatMoney(selected.amountTotal)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Công nợ còn lại: </span>
                <strong className="text-sm text-amber-700">
                  {formatMoney(selected.amountResidual)}
                </strong>
              </div>
            </div>
          }
          tabs={[
            {
              id: 'journal-items',
              label: `Bút toán định khoản (${selected.lines.length})`,
              content: (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Tài khoản</th>
                        <th className="px-3 py-2">Diễn giải</th>
                        <th className="px-3 py-2 text-right">Nợ (Debit)</th>
                        <th className="px-3 py-2 text-right">Có (Credit)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selected.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                            {l.accountCode} - {l.accountName}
                          </td>
                          <td className="px-3 py-2 text-slate-700">{l.name}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {l.debit > 0 ? formatMoney(l.debit) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {l.credit > 0 ? formatMoney(l.credit) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
            },
            {
              id: 'payments',
              label: `Lịch sử thanh toán (${selected.payments.length})`,
              content:
                selected.payments.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Chưa có đợt thanh toán nào được ghi nhận.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Mã thanh toán</th>
                          <th className="px-3 py-2">Ngày</th>
                          <th className="px-3 py-2">Tham chiếu</th>
                          <th className="px-3 py-2 text-right">Số tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selected.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2 font-semibold text-[#714b67]">
                              {p.code}
                            </td>
                            <td className="px-3 py-2">{formatDate(p.paymentDate)}</td>
                            <td className="px-3 py-2">{p.ref || '—'}</td>
                            <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                              {formatMoney(p.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ),
            },
          ]}
        />
      ) : null}

      {/* Register Payment Modal */}
      {showPayModal && selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setShowPayModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">
                Ghi nhận thanh toán — {selected.code}
              </h3>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Sổ thanh toán (Ngân hàng / Tiền mặt)
                </label>
                <select
                  value={payJournalId}
                  onChange={(e) => setPayJournalId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {payJournals.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name} ({j.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Số tiền thanh toán (tối đa {formatMoney(selected.amountResidual)})
                </label>
                <input
                  type="number"
                  min={1}
                  max={selected.amountResidual}
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nội dung / Tham chiếu
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleRegisterPayment()}
                className="rounded-md bg-[#714b67] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
              >
                {saving ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ProtectedShell>
  );
}

export default function InvoicingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Đang tải...</div>}>
      <InvoicingContent />
    </Suspense>
  );
}
