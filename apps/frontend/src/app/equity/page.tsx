'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  CapTableDto,
  EquityTransactionDto,
  OptionGrantDto,
  ShareClassDto,
  ShareholderDto,
} from '@erp/shared';
import { PieChart, Plus } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const BAR_COLORS = [
  'bg-[#714b67]',
  'bg-sky-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-indigo-500',
];

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

function formatNum(v: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(v));
}

export default function EquityPage() {
  const [tab, setTab] = useState<'captable' | 'transactions' | 'esop'>('captable');
  const [capTable, setCapTable] = useState<CapTableDto | null>(null);
  const [shareClasses, setShareClasses] = useState<ShareClassDto[]>([]);
  const [shareholders, setShareholders] = useState<ShareholderDto[]>([]);
  const [transactions, setTransactions] = useState<EquityTransactionDto[]>([]);
  const [options, setOptions] = useState<OptionGrantDto[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Quick Add Shareholder & Transaction
  const [newShName, setNewShName] = useState('');
  const [newShType, setNewShType] =
    useState<ShareholderDto['shareholderType']>('investor');
  const [txClassId, setTxClassId] = useState('');
  const [txShareholderId, setTxShareholderId] = useState('');
  const [txShares, setTxShares] = useState<number>(10000);
  const [txPrice, setTxPrice] = useState<number>(25000);
  const [txRound, setTxRound] = useState('Series A+');

  const loadAll = useCallback(async () => {
    try {
      const [cap, cls, shs, txs, opts] = await Promise.all([
        apiFetch<CapTableDto>('/equity/cap-table'),
        apiFetch<ShareClassDto[]>('/equity/share-classes'),
        apiFetch<ShareholderDto[]>('/equity/shareholders'),
        apiFetch<EquityTransactionDto[]>('/equity/transactions'),
        apiFetch<OptionGrantDto[]>('/equity/options'),
      ]);
      setCapTable(cap);
      setShareClasses(cls);
      setShareholders(shs);
      setTransactions(txs);
      setOptions(opts);
      if (cls[0]) setTxClassId((prev) => prev || cls[0].id);
      if (shs[0]) setTxShareholderId((prev) => prev || shs[0].id);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu Cap Table.',
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddShareholder = async () => {
    if (!newShName.trim()) return;
    setErrorMsg(null);
    try {
      await apiFetch('/equity/shareholders', {
        method: 'POST',
        body: JSON.stringify({
          name: newShName.trim(),
          shareholderType: newShType,
        }),
      });
      setNewShName('');
      setNoticeMsg('Đã thêm cổ đông mới.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Thêm cổ đông lỗi.');
    }
  };

  const handleIssueShares = async () => {
    if (!txClassId || !txShareholderId || txShares <= 0) return;
    setErrorMsg(null);
    try {
      await apiFetch('/equity/transactions', {
        method: 'POST',
        body: JSON.stringify({
          transactionType: 'issuance',
          shareClassId: txClassId,
          shareholderId: txShareholderId,
          shares: Number(txShares),
          pricePerShare: Number(txPrice),
          roundName: txRound.trim() || null,
        }),
      });
      setNoticeMsg('Đã phát hành cổ phần mới và cập nhật Cap Table.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Phát hành cổ phần lỗi.');
    }
  };

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <PieChart className="h-4 w-4 text-[#714b67]" />
          <h1 className="text-sm font-bold text-slate-900">
            Vốn Chủ Sở Hữu (Equity) — Cap Table & ESOP
          </h1>
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ['captable', 'Bảng Cap Table'],
              ['transactions', 'Giao dịch cổ phần'],
              ['esop', 'Quyền chọn ESOP'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === id
                  ? 'bg-[#714b67] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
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
        {/* Top Valuation KPIs */}
        {capTable && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Định giá ước tính (Fully Diluted)</div>
              <div className="mt-1 text-lg font-bold text-[#714b67] tabular-nums">
                {formatMoney(capTable.impliedValuation)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Tổng cổ phần pha loãng</div>
              <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {formatNum(capTable.totalFullyDilutedShares)} CP
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Quỹ quyền chọn ESOP</div>
              <div className="mt-1 text-lg font-bold text-sky-700 tabular-nums">
                {formatNum(capTable.totalOptionShares)} CP
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Giá cổ phần vòng gần nhất</div>
              <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                {formatMoney(capTable.latestPricePerShare)}
              </div>
            </div>
          </div>
        )}

        {tab === 'captable' && capTable && (
          <div className="space-y-4">
            {/* Visual Ownership Stacked Bar */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="text-xs font-bold text-slate-700">
                Biểu đồ tỷ lệ sở hữu (Fully Diluted — Tổng 100%)
              </div>
              <div className="flex h-6 w-full overflow-hidden rounded-lg bg-slate-100">
                {capTable.rows.map((r, idx) => (
                  <div
                    key={r.shareholderId}
                    style={{ width: `${r.fullyDilutedPct}%` }}
                    title={`${r.shareholderName}: ${r.fullyDilutedPct}%`}
                    className={`${BAR_COLORS[idx % BAR_COLORS.length]} flex items-center justify-center text-[10px] font-bold text-white`}
                  >
                    {r.fullyDilutedPct >= 8 ? `${r.fullyDilutedPct}%` : ''}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                {capTable.rows.map((r, idx) => (
                  <span key={r.shareholderId} className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${BAR_COLORS[idx % BAR_COLORS.length]}`}
                    />
                    {r.shareholderName} ({r.fullyDilutedPct}%)
                  </span>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Cổ đông</th>
                    <th className="px-4 py-2.5 text-right">Phổ thông</th>
                    <th className="px-4 py-2.5 text-right">Ưu đãi</th>
                    <th className="px-4 py-2.5 text-right">ESOP</th>
                    <th className="px-4 py-2.5 text-right">Tổng pha loãng</th>
                    <th className="px-4 py-2.5 text-right">% Sở hữu</th>
                    <th className="px-4 py-2.5 text-right">Giá trị ước tính</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {capTable.rows.map((r) => (
                    <tr key={r.shareholderId}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {r.shareholderName}
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-500">
                          {r.shareholderType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNum(r.commonShares)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNum(r.preferredShares)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-sky-700">
                        {formatNum(r.optionPoolShares)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {formatNum(r.fullyDilutedShares)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#714b67] tabular-nums">
                        {r.fullyDilutedPct.toFixed(2)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(r.estimatedValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'transactions' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Thêm cổ đông mới</h3>
                <input
                  type="text"
                  value={newShName}
                  onChange={(e) => setNewShName(e.target.value)}
                  placeholder="Tên cổ đông / Quỹ đầu tư"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <select
                  value={newShType}
                  onChange={(e) =>
                    setNewShType(e.target.value as ShareholderDto['shareholderType'])
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  <option value="founder">Founder</option>
                  <option value="investor">Nhà đầu tư</option>
                  <option value="employee">Nhân sự</option>
                  <option value="advisor">Cố vấn</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleAddShareholder()}
                  className="inline-flex w-full items-center justify-center gap-1 rounded bg-slate-800 px-3 py-1.5 font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm cổ đông
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Phát hành cổ phần mới</h3>
                <select
                  value={txShareholderId}
                  onChange={(e) => setTxShareholderId(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  {shareholders.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={txClassId}
                  onChange={(e) => setTxClassId(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  {shareClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={txShares}
                    onChange={(e) => setTxShares(Number(e.target.value))}
                    placeholder="Số CP"
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    value={txPrice}
                    onChange={(e) => setTxPrice(Number(e.target.value))}
                    placeholder="Giá / CP"
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <input
                  type="text"
                  value={txRound}
                  onChange={(e) => setTxRound(e.target.value)}
                  placeholder="Vòng gọi vốn (VD: Series A)"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void handleIssueShares()}
                  className="w-full rounded bg-[#714b67] px-3 py-1.5 font-semibold text-white hover:bg-[#5e3d56]"
                >
                  Ghi nhận phát hành
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Mã GD</th>
                    <th className="px-3 py-2.5">Cổ đông</th>
                    <th className="px-3 py-2.5">Loại CP</th>
                    <th className="px-3 py-2.5">Vòng</th>
                    <th className="px-3 py-2.5 text-right">Số lượng</th>
                    <th className="px-3 py-2.5 text-right">Tổng giá trị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 font-semibold text-[#714b67]">
                        {t.code}
                      </td>
                      <td className="px-3 py-2">{t.shareholderName}</td>
                      <td className="px-3 py-2">{t.shareClassName}</td>
                      <td className="px-3 py-2">{t.roundName || '—'}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatNum(t.shares)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatMoney(t.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'esop' && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Mã ESOP</th>
                  <th className="px-4 py-2.5">Nhân sự</th>
                  <th className="px-4 py-2.5">Ngày cấp</th>
                  <th className="px-4 py-2.5">Lịch Vesting</th>
                  <th className="px-4 py-2.5 text-right">Đã Vest / Tổng quyền chọn</th>
                  <th className="px-4 py-2.5 text-right">Giá thực hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {options.map((o) => {
                  const pct =
                    o.totalOptions > 0
                      ? Math.round((o.vestedOptions / o.totalOptions) * 100)
                      : 0;
                  return (
                    <tr key={o.id}>
                      <td className="px-4 py-2.5 font-semibold text-[#714b67]">
                        {o.code}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{o.shareholderName}</td>
                      <td className="px-4 py-2.5">
                        {new Date(o.grantDate).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="px-4 py-2.5">
                        {o.vestingMonths} tháng (Cliff {o.cliffMonths} tháng)
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="font-semibold tabular-nums">
                          {formatNum(o.vestedOptions)} / {formatNum(o.totalOptions)} ({pct}%)
                        </div>
                        <div className="mt-1 h-1.5 w-32 ml-auto overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-emerald-500"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMoney(o.strikePrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
