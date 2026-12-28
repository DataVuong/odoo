'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarDays, Plus, Trash2, X } from 'lucide-react';
import type {
  PartnerDto,
  ProductTemplateDto,
  RentalOrderDto,
  RentalOrderState,
  RentalPricingUnit,
} from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const STATE_LABELS: Record<RentalOrderState, string> = {
  draft: 'Nháp',
  confirmed: 'Đã xác nhận',
  picked_up: 'Đã giao khách',
  returned: 'Đã thu hồi',
  cancelled: 'Đã hủy',
};

const STATE_BADGE: Record<RentalOrderState, string> = {
  draft: 'bg-slate-100 text-slate-700',
  confirmed: 'bg-sky-100 text-sky-700',
  picked_up: 'bg-amber-100 text-amber-800',
  returned: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-rose-100 text-rose-700',
};

const UNIT_LABELS: Record<RentalPricingUnit, string> = {
  hour: 'Giờ',
  day: 'Ngày',
  week: 'Tuần',
};

interface DraftRentalLine {
  productId: string;
  description: string;
  quantity: number;
  startDate: string;
  endDate: string;
  pricingUnit: RentalPricingUnit;
  unitPrice: number;
  lateFeePerDay: number;
}

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('vi-VN');
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function RentalOrdersPage() {
  const [orders, setOrders] = useState<RentalOrderDto[]>([]);
  const [contacts, setContacts] = useState<PartnerDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form state
  const [partnerId, setPartnerId] = useState('');
  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftRentalLine[]>([]);

  // Return modal state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [actualReturnDate, setActualReturnDate] = useState(() =>
    toLocalDateTimeInput(new Date()),
  );
  const [returnCondition, setReturnCondition] = useState('Tốt (Nguyên vẹn)');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ordList, contactList, prodList] = await Promise.all([
        apiFetch<RentalOrderDto[]>('/rental/orders'),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setOrders(ordList);
      setContacts(contactList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được danh sách đơn cho thuê.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const partnerMap = useMemo(
    () => new Map(contacts.map((c) => [c.id, c.name])),
    [contacts],
  );

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId],
  );

  const isFormOpen = isCreating || !!selectedOrder;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (activeFilters.length > 0 && !activeFilters.includes(o.state)) {
        return false;
      }
      if (!q) return true;
      const partnerName = (partnerMap.get(o.partnerId) || '').toLowerCase();
      return o.code.toLowerCase().includes(q) || partnerName.includes(q);
    });
  }, [orders, activeFilters, search, partnerMap]);

  const makeDefaultLine = (): DraftRentalLine => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400000);
    const firstProd = products[0];
    return {
      productId: firstProd?.id ?? '',
      description: firstProd?.name ?? '',
      quantity: 1,
      startDate: toLocalDateTimeInput(now),
      endDate: toLocalDateTimeInput(tomorrow),
      pricingUnit: 'day',
      unitPrice: firstProd?.listPrice ?? 0,
      lateFeePerDay: 0,
    };
  };

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setSelectedId(null);
    setIsCreating(true);
    setPartnerId(contacts[0]?.id ?? '');
    setDepositAmount(0);
    setNote('');
    setLines([makeDefaultLine()]);
  };

  const handleCreate = async () => {
    setErrorMsg(null);
    if (!partnerId) {
      setErrorMsg('Vui lòng chọn khách hàng.');
      return;
    }
    if (lines.length === 0) {
      setErrorMsg('Vui lòng thêm ít nhất 1 thiết bị thuê.');
      return;
    }
    const payloadLines = [];
    for (let idx = 0; idx < lines.length; idx += 1) {
      const l = lines[idx];
      if (!l.productId) {
        setErrorMsg(`Dòng ${idx + 1}: vui lòng chọn sản phẩm.`);
        return;
      }
      if (!l.description.trim()) {
        setErrorMsg(`Dòng ${idx + 1}: vui lòng nhập mô tả.`);
        return;
      }
      const start = new Date(l.startDate);
      const end = new Date(l.endDate);
      if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end <= start
      ) {
        setErrorMsg(`Dòng ${idx + 1}: thời gian trả phải sau thời gian nhận.`);
        return;
      }
      payloadLines.push({
        productId: l.productId,
        description: l.description.trim(),
        quantity: Math.max(1, Math.floor(Number(l.quantity) || 1)),
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        pricingUnit: l.pricingUnit,
        unitPrice: Number(l.unitPrice) || 0,
        lateFeePerDay: Number(l.lateFeePerDay) || 0,
      });
    }

    setSaving(true);
    try {
      const created = await apiFetch<RentalOrderDto>('/rental/orders', {
        method: 'POST',
        body: JSON.stringify({
          partnerId,
          depositAmount: Number(depositAmount) || 0,
          note: note.trim() || null,
          lines: payloadLines,
          customFields: {},
        }),
      });
      setIsCreating(false);
      setSelectedId(created.id);
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo đơn cho thuê.',
      );
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (
    id: string,
    action: 'confirm' | 'pickup' | 'return' | 'cancel',
    body?: Record<string, unknown>,
  ) => {
    setErrorMsg(null);
    setSaving(true);
    try {
      await apiFetch<RentalOrderDto>(`/rental/orders/${id}/${action}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      setShowReturnModal(false);
      await loadAll();
    } catch (err) {
      setShowReturnModal(false);
      setErrorMsg(err instanceof ApiError ? err.message : 'Thao tác thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleLineProductChange = (idx: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              productId: prodId,
              description: prod ? prod.name : l.description,
              unitPrice: prod ? prod.listPrice : l.unitPrice,
            }
          : l,
      ),
    );
  };

  const columns: ColumnDef<RentalOrderDto>[] = [
    {
      accessorKey: 'code',
      header: 'Mã đơn thuê',
      cell: ({ row }) => (
        <span className="font-semibold text-[#714b67]">{row.original.code}</span>
      ),
    },
    {
      id: 'partner',
      header: 'Khách hàng',
      cell: ({ row }) =>
        partnerMap.get(row.original.partnerId) ||
        row.original.partnerId.slice(0, 8),
    },
    {
      id: 'items',
      header: 'Thiết bị',
      cell: ({ row }) => (
        <span className="text-slate-700">
          {row.original.lines.length} dòng ({row.original.lines[0]?.description || '—'})
        </span>
      ),
    },
    {
      accessorKey: 'depositAmount',
      header: 'Đặt cọc',
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatMoney(row.original.depositAmount)}
        </span>
      ),
    },
    {
      accessorKey: 'amountTotal',
      header: 'Tổng tiền thuê',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(row.original.amountTotal)}
          {row.original.lateFeeAmount > 0 && (
            <span className="ml-1 text-[11px] font-medium text-rose-600">
              (+{formatMoney(row.original.lateFeeAmount)} trễ)
            </span>
          )}
        </span>
      ),
    },
    {
      accessorKey: 'state',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATE_BADGE[row.original.state]}`}
        >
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
            label: 'Cho thuê',
            onClick: () => {
              setIsCreating(false);
              setSelectedId(null);
            },
          },
          ...(isCreating
            ? [{ label: 'Tạo mới' }]
            : selectedOrder
              ? [{ label: selectedOrder.code }]
              : []),
        ]}
        newLabel="Mới"
        onNew={handleOpenCreate}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'draft', label: 'Nháp' },
          { id: 'confirmed', label: 'Đã xác nhận' },
          { id: 'picked_up', label: 'Đã giao khách' },
          { id: 'returned', label: 'Đã thu hồi' },
          { id: 'cancelled', label: 'Đã hủy' },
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
        extraActions={
          <Link
            href="/rental/schedule"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Lịch cho thuê
          </Link>
        }
      />

      {errorMsg && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {errorMsg}
        </div>
      )}

      {!isFormOpen ? (
        loading ? (
          <div className="p-6 text-sm text-slate-500">
            Đang tải đơn cho thuê...
          </div>
        ) : (
          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <DataListView
              data={filtered}
              columns={columns}
              enableCsvExport
              csvFileName="rental-orders.csv"
              onRowClick={(r) => {
                setErrorMsg(null);
                setIsCreating(false);
                setSelectedId(r.id);
              }}
            />
          </div>
        )
      ) : isCreating ? (
        <FormViewShell
          title="Tạo đơn cho thuê mới"
          subtitle="Hệ thống sẽ tự động kiểm tra trùng lịch khi xác nhận đơn"
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'confirmed', label: 'Đã xác nhận' },
            { id: 'picked_up', label: 'Đã giao khách' },
            { id: 'returned', label: 'Đã thu hồi' },
          ]}
          activeStatus="draft"
          actions={[
            {
              label: saving ? 'Đang lưu...' : 'Lưu',
              variant: 'primary',
              disabled: saving,
              onClick: () => void handleCreate(),
            },
            {
              label: 'Hủy bỏ',
              variant: 'secondary',
              onClick: () => {
                setIsCreating(false);
                setErrorMsg(null);
              },
            },
          ]}
          tabs={[
            {
              id: 'lines',
              label: 'Thiết bị cho thuê',
              content: (
                <div className="space-y-3">
                  {lines.map((line, idx) => (
                    <div
                      key={idx}
                      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Sản phẩm *
                          </label>
                          <select
                            value={line.productId}
                            onChange={(e) =>
                              handleLineProductChange(idx, e.target.value)
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="">-- Chọn sản phẩm --</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Mô tả *
                          </label>
                          <input
                            type="text"
                            value={line.description}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? { ...l, description: e.target.value }
                                    : l,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                              Số lượng
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={line.quantity}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx
                                      ? { ...l, quantity: Number(e.target.value) }
                                      : l,
                                  ),
                                )
                              }
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs tabular-nums"
                            />
                          </div>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="mb-1 rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Bắt đầu thuê *
                          </label>
                          <input
                            type="datetime-local"
                            value={line.startDate}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? { ...l, startDate: e.target.value }
                                    : l,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Kết thúc thuê *
                          </label>
                          <input
                            type="datetime-local"
                            value={line.endDate}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? { ...l, endDate: e.target.value }
                                    : l,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Đơn vị tính giá
                          </label>
                          <select
                            value={line.pricingUnit}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? {
                                        ...l,
                                        pricingUnit: e.target
                                          .value as RentalPricingUnit,
                                      }
                                    : l,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="hour">Theo giờ</option>
                            <option value="day">Theo ngày</option>
                            <option value="week">Theo tuần</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Đơn giá (VND)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={line.unitPrice}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? { ...l, unitPrice: Number(e.target.value) }
                                    : l,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Phí trả trễ / ngày
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={line.lateFeePerDay}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? {
                                        ...l,
                                        lateFeePerDay: Number(e.target.value),
                                      }
                                    : l,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [...prev, makeDefaultLine()])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#714b67] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Thêm dòng thiết bị
                  </button>
                </div>
              ),
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Khách hàng *
                </label>
                <select
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
                >
                  <option value="">-- Chọn khách hàng --</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Điều khoản giao nhận, giấy tờ đặt cọc..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
                />
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tiền đặt cọc (VND)
                </label>
                <input
                  type="number"
                  min={0}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#714b67] focus:outline-none"
                />
              </div>
            </div>
          }
        />
      ) : selectedOrder ? (
        <FormViewShell
          title={selectedOrder.code}
          subtitle={
            partnerMap.get(selectedOrder.partnerId) || selectedOrder.partnerId
          }
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'confirmed', label: 'Đã xác nhận' },
            { id: 'picked_up', label: 'Đã giao khách' },
            { id: 'returned', label: 'Đã thu hồi' },
          ]}
          activeStatus={selectedOrder.state}
          chatter={{ resModel: 'rental.order', resId: selectedOrder.id }}
          actions={[
            ...(selectedOrder.state === 'draft'
              ? [
                  {
                    label: 'Xác nhận (Check lịch)',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selectedOrder.id, 'confirm'),
                  },
                ]
              : []),
            ...(selectedOrder.state === 'confirmed'
              ? [
                  {
                    label: 'Giao khách (Pickup)',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selectedOrder.id, 'pickup'),
                  },
                ]
              : []),
            ...(selectedOrder.state === 'picked_up'
              ? [
                  {
                    label: 'Thu hồi (Return)',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => {
                      setActualReturnDate(toLocalDateTimeInput(new Date()));
                      setReturnCondition('Tốt (Nguyên vẹn)');
                      setShowReturnModal(true);
                    },
                  },
                ]
              : []),
            ...(selectedOrder.state === 'draft' ||
            selectedOrder.state === 'confirmed'
              ? [
                  {
                    label: 'Hủy đơn',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void runAction(selectedOrder.id, 'cancel'),
                  },
                ]
              : []),
            {
              label: 'Quay lại',
              variant: 'secondary',
              onClick: () => setSelectedId(null),
            },
          ]}
          tabs={[
            {
              id: 'lines',
              label: 'Chi tiết thiết bị thuê',
              content: (
                <div>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Thiết bị</th>
                          <th className="px-3 py-2">Thời gian thuê</th>
                          <th className="px-3 py-2 text-right">SL</th>
                          <th className="px-3 py-2 text-right">Đơn giá</th>
                          <th className="px-3 py-2 text-right">Thành tiền</th>
                          <th className="px-3 py-2 text-right">Phí trễ</th>
                          <th className="px-3 py-2">Tình trạng trả</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedOrder.lines.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {l.description}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              <div>{formatDateTime(l.startDate)}</div>
                              <div className="text-[11px] text-slate-400">
                                → {formatDateTime(l.endDate)}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {l.quantity}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {formatMoney(l.unitPrice)}/
                              {UNIT_LABELS[l.pricingUnit]}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {formatMoney(l.subtotal)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-rose-600 tabular-nums">
                              {l.lateFeeAmount > 0
                                ? formatMoney(l.lateFeeAmount)
                                : '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {l.returnCondition || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 flex flex-col items-end gap-1 text-sm">
                    <div>
                      Tiền thuê:{' '}
                      <span className="font-semibold tabular-nums">
                        {formatMoney(selectedOrder.amountTotal)}
                      </span>
                    </div>
                    {selectedOrder.lateFeeAmount > 0 && (
                      <div className="text-rose-600">
                        Phí trả trễ:{' '}
                        <span className="font-semibold tabular-nums">
                          {formatMoney(selectedOrder.lateFeeAmount)}
                        </span>
                      </div>
                    )}
                    <div className="text-base font-bold text-[#714b67]">
                      Tổng cộng:{' '}
                      <span className="tabular-nums">
                        {formatMoney(
                          selectedOrder.amountTotal +
                            selectedOrder.lateFeeAmount,
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Khách hàng
                </div>
                <div className="mt-0.5 text-sm font-medium text-slate-900">
                  {partnerMap.get(selectedOrder.partnerId) ||
                    selectedOrder.partnerId}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Tiền đặt cọc
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatMoney(selectedOrder.depositAmount)}
                </div>
              </div>
              {selectedOrder.note && (
                <div>
                  <div className="text-[11px] font-semibold uppercase text-slate-400">
                    Ghi chú
                  </div>
                  <div className="mt-0.5 text-xs text-slate-700">
                    {selectedOrder.note}
                  </div>
                </div>
              )}
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Thời điểm giao
                </div>
                <div className="mt-0.5 text-xs text-slate-700">
                  {formatDateTime(selectedOrder.pickedUpAt)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Thời điểm thu hồi
                </div>
                <div className="mt-0.5 text-xs text-slate-700">
                  {formatDateTime(selectedOrder.returnedAt)}
                </div>
              </div>
            </div>
          }
        />
      ) : null}

      {/* Return Modal */}
      {showReturnModal && selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setShowReturnModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Thu hồi thiết bị — {selectedOrder.code}
              </h3>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Thời gian trả thực tế
                </label>
                <input
                  type="datetime-local"
                  value={actualReturnDate}
                  onChange={(e) => setActualReturnDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Nếu trả sau ngày hẹn, hệ thống sẽ tự động tính phí trả trễ
                  theo từng dòng.
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tình trạng thiết bị khi thu hồi
                </label>
                <input
                  type="text"
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(selectedOrder.id, 'return', {
                    actualReturnDate: new Date(actualReturnDate).toISOString(),
                    returnCondition: returnCondition.trim() || 'Good',
                  })
                }
                disabled={saving}
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Đang xử lý...' : 'Xác nhận thu hồi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ProtectedShell>
  );
}
