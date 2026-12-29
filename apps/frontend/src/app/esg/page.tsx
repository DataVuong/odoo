'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  EsgDashboardDto,
  EsgEmissionEntryDto,
  EsgScope,
} from '@erp/shared';
import { Leaf, Plus, RefreshCw } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const SCOPE_LABELS: Record<EsgScope, string> = {
  scope_1: 'Scope 1 (Trực tiếp)',
  scope_2: 'Scope 2 (Điện năng)',
  scope_3: 'Scope 3 (Chuỗi giá trị)',
};

export default function EsgPage() {
  const [dashboard, setDashboard] = useState<EsgDashboardDto | null>(null);
  const [emissions, setEmissions] = useState<EsgEmissionEntryDto[]>([]);
  const [period, setPeriod] = useState('2026-Q3');
  const [scope, setScope] = useState<EsgScope>('scope_2');
  const [category, setCategory] = useState('Điện năng');
  const [activityLabel, setActivityLabel] = useState('');
  const [quantity, setQuantity] = useState<number>(1000);
  const [unit, setUnit] = useState('kWh');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [dash, list] = await Promise.all([
        apiFetch<EsgDashboardDto>('/esg/dashboard'),
        apiFetch<EsgEmissionEntryDto[]>('/esg/emissions'),
      ]);
      setDashboard(dash);
      setEmissions(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu ESG.',
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddEmission = async () => {
    if (!activityLabel.trim() || Number(quantity) <= 0) {
      setErrorMsg('Vui lòng nhập mô tả hoạt động và số lượng tiêu thụ.');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await apiFetch('/esg/emissions', {
        method: 'POST',
        body: JSON.stringify({
          period,
          scope,
          category,
          activityLabel: activityLabel.trim(),
          quantity: Number(quantity),
          unit,
        }),
      });
      setActivityLabel('');
      setNoticeMsg('Đã ghi nhận bản ghi phát thải CO2e.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không lưu được dữ liệu ESG.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtractFromAccounting = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ createdCount: number }>(
        '/esg/extract-from-accounting',
        { method: 'POST' },
      );
      setNoticeMsg(
        `Đã trích xuất ${res.createdCount} bản ghi phát thải Scope 3 từ hóa đơn mua hàng kế toán.`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Trích xuất thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const totalKg = dashboard?.totalCo2eKg || 1;

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <Leaf className="h-4 w-4 text-emerald-600" />
          <h1 className="text-sm font-bold text-slate-900">
            Báo cáo ESG & Phát thải Carbon (CO2e)
          </h1>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleExtractFromAccounting()}
          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
          Trích xuất từ Hóa đơn Kế toán
        </button>
      </div>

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

      <div className="flex-1 overflow-auto p-4 sm:p-6 space-y-5">
        {/* Carbon KPI Cards */}
        {dashboard && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Tổng phát thải CO2e</div>
              <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                {dashboard.totalCo2eTonnes.toFixed(2)} tấn
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                ({dashboard.totalCo2eKg.toLocaleString('vi-VN')} kg CO2e)
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Scope 1 (Trực tiếp)</div>
              <div className="mt-1 text-lg font-bold text-amber-700 tabular-nums">
                {dashboard.byScope.scope_1.toLocaleString('vi-VN')} kg
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Scope 2 (Điện năng)</div>
              <div className="mt-1 text-lg font-bold text-sky-700 tabular-nums">
                {dashboard.byScope.scope_2.toLocaleString('vi-VN')} kg
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Scope 3 (Chuỗi cung ứng)</div>
              <div className="mt-1 text-lg font-bold text-[#714b67] tabular-nums">
                {dashboard.byScope.scope_3.toLocaleString('vi-VN')} kg
              </div>
            </div>
          </div>
        )}

        {/* Scope Breakdown Visual */}
        {dashboard && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <div className="text-xs font-bold text-slate-700">
              Cơ cấu phát thải theo Phạm vi (Scope 1 / 2 / 3)
            </div>
            <div className="flex h-5 w-full overflow-hidden rounded-lg bg-slate-100">
              <div
                style={{ width: `${(dashboard.byScope.scope_1 / totalKg) * 100}%` }}
                className="bg-amber-500"
                title="Scope 1"
              />
              <div
                style={{ width: `${(dashboard.byScope.scope_2 / totalKg) * 100}%` }}
                className="bg-sky-500"
                title="Scope 2"
              />
              <div
                style={{ width: `${(dashboard.byScope.scope_3 / totalKg) * 100}%` }}
                className="bg-[#714b67]"
                title="Scope 3"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Add Emission Entry */}
          <div className="h-fit rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Ghi nhận phát thải mới
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Kỳ</label>
                <input
                  type="text"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Phạm vi</label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as EsgScope)}
                  className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                >
                  <option value="scope_1">Scope 1</option>
                  <option value="scope_2">Scope 2</option>
                  <option value="scope_3">Scope 3</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Hoạt động *</label>
              <input
                type="text"
                value={activityLabel}
                onChange={(e) => setActivityLabel(e.target.value)}
                placeholder="VD: Điện tiêu thụ văn phòng tháng 12"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Nhóm"
                className="rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="rounded border border-slate-300 px-2 py-1.5 text-right text-sm tabular-nums"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="rounded border border-slate-300 px-2 py-1.5 text-sm"
              >
                <option value="kWh">kWh</option>
                <option value="L">Lít xăng</option>
                <option value="m3">m³ nước</option>
                <option value="km">km di chuyển</option>
              </select>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAddEmission()}
              className="inline-flex w-full items-center justify-center gap-1 rounded bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Ghi nhận & Tính CO2e
            </button>
          </div>

          {/* Emissions List + Metrics */}
          <div className="space-y-4 lg:col-span-2">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Kỳ</th>
                    <th className="px-3 py-2.5">Phạm vi</th>
                    <th className="px-3 py-2.5">Hoạt động</th>
                    <th className="px-3 py-2.5 text-right">Tiêu thụ</th>
                    <th className="px-3 py-2.5 text-right">Phát thải CO2e</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {emissions.map((e) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2 font-mono">{e.period}</td>
                      <td className="px-3 py-2">{SCOPE_LABELS[e.scope]}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {e.activityLabel}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {e.quantity.toLocaleString('vi-VN')} {e.unit}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-700 tabular-nums">
                        {e.co2eKg.toLocaleString('vi-VN')} kg
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {dashboard && dashboard.metrics.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Chỉ số Môi trường, Xã hội & Quản trị (E-S-G)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {dashboard.metrics.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                    >
                      <div className="text-[10px] font-bold uppercase text-[#714b67]">
                        {m.pillar} · {m.period}
                      </div>
                      <div className="mt-1 font-semibold text-slate-900">
                        {m.name}
                      </div>
                      <div className="mt-1 text-sm font-bold text-emerald-700 tabular-nums">
                        {m.value} {m.unit}
                        {m.targetValue != null && (
                          <span className="ml-2 text-[11px] font-normal text-slate-500">
                            (Mục tiêu: {m.targetValue} {m.unit})
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ProtectedShell>
  );
}
