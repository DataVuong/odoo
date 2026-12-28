'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Activity,
  DollarSign,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  BillingInterval,
  PartnerDto,
  ProductTemplateDto,
  SubscriptionDto,
  SubscriptionKpiDto,
  SubscriptionPlanDto,
  SubscriptionState,
} from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const STATE_LABELS: Record<SubscriptionState, string> = {
  draft: 'Nháp',
  active: 'Đang hoạt động',
  paused: 'Tạm dừng',
  cancelled: 'Đã hủy',
  expired: 'Hết hạn',
};

const STATE_BADGE: Record<SubscriptionState, string> = {
  draft: 'bg-slate-100 text-slate-700',
  active: 'bg-emerald-100 text-emerald-700',
  paused: 'bg-amber-100 text-amber-700',
  cancelled: 'bg-rose-100 text-rose-700',
  expired: 'bg-slate-200 text-slate-600',
};

const INTERVAL_LABELS: Record<BillingInterval, string> = {
  monthly: 'Hàng tháng',
  quarterly: 'Hàng quý',
  yearly: 'Hàng năm',
};

interface DraftLine {
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
}

export default function SubscriptionsPage() {
  const [subscriptions, setSubscriptions] = useState<SubscriptionDto[]>([]);
  const [kpis, setKpis] = useState<SubscriptionKpiDto | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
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
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Create form state
  const [partnerId, setPartnerId] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [autoRenew, setAutoRenew] = useState(true);
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: '', description: '', quantity: 1, unitPrice: 0 },
  ]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [subList, kpiData, planList, contactList, prodList] =
        await Promise.all([
          apiFetch<SubscriptionDto[]>('/subscriptions'),
          apiFetch<SubscriptionKpiDto>('/subscriptions/kpis').catch(() => null),
          apiFetch<SubscriptionPlanDto[]>('/subscriptions/plans').catch(() => []),
          apiFetch<PartnerDto[]>('/contacts').catch(() => []),
          apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
        ]);
      setSubscriptions(subList);
      setKpis(kpiData);
      setPlans(planList);
      setContacts(contactList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu gói định kỳ.',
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

  const selectedSub = useMemo(
    () => subscriptions.find((s) => s.id === selectedId) ?? null,
    [subscriptions, selectedId],
  );

  const isFormOpen = isCreating || !!selectedSub;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((s) => {
      if (activeFilters.length > 0 && !activeFilters.includes(s.state)) {
        return false;
      }
      if (!q) return true;
      const partnerName = (partnerMap.get(s.partnerId) || '').toLowerCase();
      return (
        s.code.toLowerCase().includes(q) ||
        (s.planName || '').toLowerCase().includes(q) ||
        partnerName.includes(q)
      );
    });
  }, [subscriptions, activeFilters, search, partnerMap]);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSelectedId(null);
    setIsCreating(true);
    const firstPlan = plans[0];
    setPartnerId(contacts[0]?.id ?? '');
    setPlanId(firstPlan?.id ?? '');
    setAutoRenew(firstPlan?.autoRenew ?? true);
    setStartDate(new Date().toISOString().slice(0, 10));
    setLines([
      {
        productId: '',
        description: firstPlan ? firstPlan.name : '',
        quantity: 1,
        unitPrice: firstPlan ? firstPlan.price : 0,
      },
    ]);
  };

  const handlePlanChange = (newPlanId: string) => {
    setPlanId(newPlanId);
    const plan = plans.find((p) => p.id === newPlanId);
    if (plan) {
      setAutoRenew(plan.autoRenew);
      setLines((prev) => {
        if (
          prev.length === 1 &&
          (!prev[0].description || plans.some((p) => p.name === prev[0].description))
        ) {
          return [{ ...prev[0], description: plan.name, unitPrice: plan.price }];
        }
        return prev;
      });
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

  const handleCreate = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    if (!partnerId) {
      setErrorMsg('Vui lòng chọn khách hàng.');
      return;
    }
    if (!planId) {
      setErrorMsg('Vui lòng chọn gói cước.');
      return;
    }
    const validLines = lines
      .filter((l) => l.description.trim())
      .map((l) => ({
        productId: l.productId || null,
        description: l.description.trim(),
        quantity: Number(l.quantity) || 1,
        unitPrice: Number(l.unitPrice) || 0,
      }));
    if (validLines.length === 0) {
      setErrorMsg('Vui lòng nhập ít nhất 1 dòng dịch vụ.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiFetch<SubscriptionDto>('/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          partnerId,
          planId,
          startDate: startDate
            ? new Date(`${startDate}T00:00:00.000Z`).toISOString()
            : undefined,
          autoRenew,
          lines: validLines,
          customFields: {},
        }),
      });
      setIsCreating(false);
      setSelectedId(created.id);
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo gói đăng ký.',
      );
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (id: string, action: 'activate' | 'pause' | 'cancel') => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSaving(true);
    try {
      await apiFetch<SubscriptionDto>(`/subscriptions/${id}/${action}`, {
        method: 'POST',
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Thao tác thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const runRenewals = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ renewedIds: string[]; expiredIds: string[] }>(
        '/subscriptions/run-renewals',
        { method: 'POST', body: JSON.stringify({}) },
      );
      setNoticeMsg(
        `Đã quét gia hạn: ${res.renewedIds.length} gói được gia hạn, ${res.expiredIds.length} gói hết hạn.`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể chạy gia hạn.',
      );
    } finally {
      setSaving(false);
    }
  };

  const draftTotal = useMemo(
    () =>
      lines.reduce(
        (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
        0,
      ),
    [lines],
  );

  const columns: ColumnDef<SubscriptionDto>[] = [
    {
      accessorKey: 'code',
      header: 'Mã gói',
      cell: ({ row }) => (
        <span className="font-semibold text-[#714b67]">{row.original.code}</span>
      ),
    },
    {
      id: 'partner',
      header: 'Khách hàng',
      cell: ({ row }) =>
        partnerMap.get(row.original.partnerId) || row.original.partnerId.slice(0, 8),
    },
    {
      id: 'plan',
      header: 'Gói dịch vụ',
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-slate-900">
            {row.original.planName || '—'}
          </div>
          <div className="text-[11px] text-slate-500">
            {INTERVAL_LABELS[row.original.billingInterval]}{' '}
            {row.original.autoRenew ? '• Tự gia hạn' : '• Thủ công'}
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'mrrAmount',
      header: 'MRR',
      cell: ({ row }) => (
        <span className="font-medium tabular-nums">
          {formatMoney(row.original.mrrAmount)}
        </span>
      ),
    },
    {
      accessorKey: 'recurringTotal',
      header: 'Giá trị kỳ',
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatMoney(row.original.recurringTotal)}
        </span>
      ),
    },
    {
      accessorKey: 'nextBillingDate',
      header: 'Kỳ thu tiếp theo',
      cell: ({ row }) => formatDate(row.original.nextBillingDate),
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
            label: 'Gói định kỳ',
            onClick: () => {
              setIsCreating(false);
              setSelectedId(null);
            },
          },
          ...(isCreating
            ? [{ label: 'Tạo mới' }]
            : selectedSub
              ? [{ label: selectedSub.code }]
              : []),
        ]}
        newLabel="Mới"
        onNew={handleOpenCreate}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'active', label: 'Đang hoạt động' },
          { id: 'draft', label: 'Nháp' },
          { id: 'paused', label: 'Tạm dừng' },
          { id: 'cancelled', label: 'Đã hủy' },
          { id: 'expired', label: 'Hết hạn' },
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runRenewals()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`}
              />
              Chạy gia hạn ngay
            </button>
            <Link
              href="/subscriptions/plans"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Repeat className="h-3.5 w-3.5" />
              Gói cước
            </Link>
          </div>
        }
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
        <div className="flex-1 overflow-auto p-4 sm:p-6 space-y-5">
          {/* KPI Dashboard */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>MRR (Doanh thu tháng)</span>
                <DollarSign className="h-4 w-4 text-[#714b67]" />
              </div>
              <div className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
                {formatMoney(kpis?.mrr ?? 0)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>ARR (Doanh thu năm)</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-lg font-bold text-emerald-700 tabular-nums">
                {formatMoney(kpis?.arr ?? 0)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Đang hoạt động</span>
                <Activity className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
                {kpis?.activeCount ?? 0}
                <span className="ml-2 text-xs font-normal text-slate-500">
                  ({kpis?.pausedCount ?? 0} tạm dừng)
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Tỷ lệ rời bỏ (Churn)</span>
                <TrendingDown className="h-4 w-4 text-rose-600" />
              </div>
              <div className="mt-2 text-lg font-bold text-rose-700 tabular-nums">
                {(kpis?.churnRate ?? 0).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Tỷ lệ gia hạn</span>
                <RefreshCw className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="mt-2 text-lg font-bold text-indigo-700 tabular-nums">
                {(kpis?.renewalRate ?? 0).toFixed(1)}%
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-6 text-sm text-slate-500">Đang tải danh sách gói định kỳ...</div>
          ) : (
            <DataListView
              data={filtered}
              columns={columns}
              enableCsvExport
              csvFileName="subscriptions.csv"
              onRowClick={(r) => {
                setErrorMsg(null);
                setIsCreating(false);
                setSelectedId(r.id);
              }}
            />
          )}
        </div>
      ) : isCreating ? (
        <FormViewShell
          title="Tạo gói đăng ký mới"
          subtitle="Thiết lập hợp đồng định kỳ và chu kỳ thu phí tự động"
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'active', label: 'Đang hoạt động' },
            { id: 'paused', label: 'Tạm dừng' },
            { id: 'cancelled', label: 'Đã hủy' },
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
              label: 'Chi tiết dịch vụ định kỳ',
              content: (
                <div className="space-y-3">
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Sản phẩm</th>
                          <th className="px-3 py-2">Mô tả *</th>
                          <th className="w-24 px-3 py-2 text-right">SL</th>
                          <th className="w-36 px-3 py-2 text-right">Đơn giá</th>
                          <th className="w-32 px-3 py-2 text-right">Thành tiền</th>
                          <th className="w-10 px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((line, idx) => (
                          <tr key={idx}>
                            <td className="px-2 py-1.5">
                              <select
                                value={line.productId}
                                onChange={(e) =>
                                  handleLineProductChange(idx, e.target.value)
                                }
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
                                placeholder="Tên dịch vụ / gói..."
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="px-2 py-1.5">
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
                                className="w-full rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-2 py-1.5">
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
                                className="w-full rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-3 py-1.5 text-right font-medium tabular-nums">
                              {formatMoney(
                                (Number(line.quantity) || 0) *
                                  (Number(line.unitPrice) || 0),
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              {lines.length > 1 && (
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
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between">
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
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#714b67] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm dòng dịch vụ
                    </button>
                    <div className="text-sm font-bold text-slate-900">
                      Tổng giá trị kỳ:{' '}
                      <span className="text-[#714b67]">
                        {formatMoney(draftTotal)}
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
                  Gói cước *
                </label>
                <select
                  value={planId}
                  onChange={(e) => handlePlanChange(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
                >
                  <option value="">-- Chọn gói cước --</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({INTERVAL_LABELS[p.billingInterval]} -{' '}
                      {formatMoney(p.price)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày bắt đầu
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
                />
              </div>
              <div className="pt-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={autoRenew}
                    onChange={(e) => setAutoRenew(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#714b67]"
                  />
                  Tự động gia hạn khi đến kỳ
                </label>
              </div>
            </div>
          }
        />
      ) : selectedSub ? (
        <FormViewShell
          title={selectedSub.code}
          subtitle={`${partnerMap.get(selectedSub.partnerId) || selectedSub.partnerId} • ${selectedSub.planName || ''}`}
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'active', label: 'Đang hoạt động' },
            { id: 'paused', label: 'Tạm dừng' },
            { id: 'cancelled', label: 'Đã hủy' },
          ]}
          activeStatus={selectedSub.state}
          chatter={{ resModel: 'subscription', resId: selectedSub.id }}
          actions={[
            ...(selectedSub.state === 'draft' || selectedSub.state === 'paused'
              ? [
                  {
                    label: 'Kích hoạt',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selectedSub.id, 'activate'),
                  },
                ]
              : []),
            ...(selectedSub.state === 'active'
              ? [
                  {
                    label: 'Tạm dừng',
                    variant: 'secondary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selectedSub.id, 'pause'),
                  },
                ]
              : []),
            ...(selectedSub.state !== 'cancelled' &&
            selectedSub.state !== 'expired'
              ? [
                  {
                    label: 'Hủy gói',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void runAction(selectedSub.id, 'cancel'),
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
              label: 'Dịch vụ định kỳ',
              content: (
                <div>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Mô tả</th>
                          <th className="px-3 py-2 text-right">Số lượng</th>
                          <th className="px-3 py-2 text-right">Đơn giá</th>
                          <th className="px-3 py-2 text-right">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedSub.lines.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {l.description}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {l.quantity}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {formatMoney(l.unitPrice)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {formatMoney(l.subtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex justify-end text-sm font-bold text-slate-900">
                    Tổng giá trị kỳ:{' '}
                    <span className="ml-2 text-[#714b67]">
                      {formatMoney(selectedSub.recurringTotal)}
                    </span>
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
                  {partnerMap.get(selectedSub.partnerId) ||
                    selectedSub.partnerId}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Gói cước
                </div>
                <div className="mt-0.5 text-sm font-medium text-slate-900">
                  {selectedSub.planName || '—'} (
                  {INTERVAL_LABELS[selectedSub.billingInterval]})
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Tự động gia hạn
                </div>
                <div className="mt-0.5 text-sm font-medium text-slate-900">
                  {selectedSub.autoRenew ? 'Có' : 'Không'} (
                  {selectedSub.renewalCount} lần đã gia hạn)
                </div>
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Ngày bắt đầu
                </div>
                <div className="mt-0.5 text-sm text-slate-800">
                  {formatDate(selectedSub.startDate)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Kỳ thu tiếp theo
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#714b67]">
                  {formatDate(selectedSub.nextBillingDate)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  MRR đóng góp
                </div>
                <div className="mt-0.5 text-sm font-bold text-emerald-700">
                  {formatMoney(selectedSub.mrrAmount)}
                </div>
              </div>
            </div>
          }
        />
      ) : null}
    </ProtectedShell>
  );
}
