'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus } from 'lucide-react';
import type { BillingInterval, SubscriptionPlanDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const INTERVAL_LABELS: Record<BillingInterval, string> = {
  monthly: 'Hàng tháng',
  quarterly: 'Hàng quý',
  yearly: 'Hàng năm',
};

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function SubscriptionPlansPage() {
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [billingInterval, setBillingInterval] =
    useState<BillingInterval>('monthly');
  const [price, setPrice] = useState<number>(0);
  const [trialDays, setTrialDays] = useState<number>(0);
  const [autoRenew, setAutoRenew] = useState(true);
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<SubscriptionPlanDto[]>('/subscriptions/plans');
      setPlans(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được gói cước.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const handleCreate = async () => {
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập tên gói cước.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch<SubscriptionPlanDto>('/subscriptions/plans', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          billingInterval,
          price: Number(price) || 0,
          trialDays: Math.max(0, Math.floor(Number(trialDays) || 0)),
          autoRenew,
          description: description.trim() || null,
        }),
      });
      setName('');
      setPrice(0);
      setTrialDays(0);
      setDescription('');
      await loadPlans();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo gói cước.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedShell>
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/subscriptions"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Danh sách gói đăng ký
          </Link>
          <h1 className="text-sm font-bold text-slate-900">
            Cấu hình Gói cước định kỳ
          </h1>
        </div>
      </div>

      {errorMsg && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {errorMsg}
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-6 overflow-auto p-4 sm:p-6 lg:grid-cols-3">
        <div className="h-fit rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="mb-4 text-sm font-bold text-slate-900">
            Thêm gói cước mới
          </h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên gói *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Gói Pro Hàng Tháng"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chu kỳ thanh toán
              </label>
              <select
                value={billingInterval}
                onChange={(e) =>
                  setBillingInterval(e.target.value as BillingInterval)
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
              >
                <option value="monthly">Hàng tháng</option>
                <option value="quarterly">Hàng quý</option>
                <option value="yearly">Hàng năm</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giá gói (VND)
                </label>
                <input
                  type="number"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#714b67] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Dùng thử (ngày)
                </label>
                <input
                  type="number"
                  min={0}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#714b67] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mô tả
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Quyền lợi của gói..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#714b67] focus:outline-none"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={autoRenew}
                onChange={(e) => setAutoRenew(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#714b67]"
              />
              Mặc định tự động gia hạn
            </label>
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={saving}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#714b67] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Đang tạo...' : 'Tạo gói cước'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">
                Danh sách gói cước ({plans.length})
              </h2>
            </div>
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Đang tải...
              </div>
            ) : plans.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Chưa có gói cước nào.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {p.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {INTERVAL_LABELS[p.billingInterval]}
                        {p.trialDays > 0 ? ` • Dùng thử ${p.trialDays} ngày` : ''}
                        {p.autoRenew ? ' • Tự động gia hạn' : ' • Gia hạn thủ công'}
                      </div>
                      {p.description && (
                        <div className="mt-1 text-xs text-slate-600">
                          {p.description}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-[#714b67] tabular-nums">
                        {formatMoney(p.price)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </ProtectedShell>
  );
}
