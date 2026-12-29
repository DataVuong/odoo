'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  AgedPartnerRowDto,
  BalanceSheetReportDto,
  PnlReportDto,
  TrialBalanceRowDto,
} from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

type ReportTab = 'pnl' | 'balance-sheet' | 'trial-balance' | 'ledger' | 'aged';

interface LedgerRow {
  lineId: string;
  moveCode: string;
  date: string;
  accountCode: string;
  accountName: string;
  label: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function FinancialReportsPage() {
  const [tab, setTab] = useState<ReportTab>('pnl');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [agedType, setAgedType] = useState<'receivable' | 'payable'>('receivable');

  const [pnl, setPnl] = useState<PnlReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);
  const [tb, setTb] = useState<TrialBalanceRowDto[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [aged, setAged] = useState<AgedPartnerRowDto[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setErrorMsg(null);
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const qStr = qs.toString() ? `?${qs.toString()}` : '';
    const asOfStr = to ? `?asOf=${to}` : '';

    try {
      const [pnlData, bsData, tbData, glData, agedData] = await Promise.all([
        apiFetch<PnlReportDto>(`/accounting/reports/pnl${qStr}`),
        apiFetch<BalanceSheetReportDto>(
          `/accounting/reports/balance-sheet${asOfStr}`,
        ),
        apiFetch<TrialBalanceRowDto[]>(
          `/accounting/reports/trial-balance${qStr}`,
        ),
        apiFetch<LedgerRow[]>(`/accounting/reports/general-ledger${qStr}`),
        apiFetch<AgedPartnerRowDto[]>(
          `/accounting/reports/aged?type=${agedType}${to ? `&asOf=${to}` : ''}`,
        ),
      ]);
      setPnl(pnlData);
      setBs(bsData);
      setTb(tbData);
      setLedger(glData);
      setAged(agedData);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được báo cáo tài chính.',
      );
    }
  }, [from, to, agedType]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['pnl', 'Kết quả kinh doanh (P&L)'],
              ['balance-sheet', 'Bảng cân đối kế toán'],
              ['trial-balance', 'Cân đối số phát sinh'],
              ['ledger', 'Sổ cái'],
              ['aged', 'Báo cáo tuổi nợ'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === id
                  ? 'bg-[#714b67] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
          <span>→</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {errorMsg}
        </div>
      )}

      <div className="flex-1 overflow-auto p-4 sm:p-6">
        {tab === 'pnl' && pnl && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Tổng Doanh thu</div>
                <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                  {formatMoney(pnl.totalIncome)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Tổng Chi phí</div>
                <div className="mt-1 text-xl font-bold text-rose-700 tabular-nums">
                  {formatMoney(pnl.totalExpense)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Lợi nhuận thuần</div>
                <div className="mt-1 text-xl font-bold text-[#714b67] tabular-nums">
                  {formatMoney(pnl.netProfit)}
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Mã TK</th>
                    <th className="px-4 py-2.5">Khoản mục</th>
                    <th className="px-4 py-2.5 text-right">Số tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-emerald-50/50 font-bold">
                    <td colSpan={3} className="px-4 py-2 text-emerald-800">
                      DOANH THU
                    </td>
                  </tr>
                  {pnl.incomeRows.map((r) => (
                    <tr key={r.accountId}>
                      <td className="px-4 py-2 font-mono">{r.code}</td>
                      <td className="px-4 py-2">{r.name}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">
                        {formatMoney(r.balance)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-rose-50/50 font-bold">
                    <td colSpan={3} className="px-4 py-2 text-rose-800">
                      CHI PHÍ
                    </td>
                  </tr>
                  {pnl.expenseRows.map((r) => (
                    <tr key={r.accountId}>
                      <td className="px-4 py-2 font-mono">{r.code}</td>
                      <td className="px-4 py-2">{r.name}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">
                        {formatMoney(r.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'balance-sheet' && bs && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Tổng Tài sản (Assets)</div>
                <div className="mt-1 text-xl font-bold text-[#714b67] tabular-nums">
                  {formatMoney(bs.totalAssets)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  Tổng Nguồn vốn (Nợ + Vốn CSH + LN chưa phân phối)
                </div>
                <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                  {formatMoney(bs.totalLiabilitiesAndEquity)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-bold">
                  TÀI SẢN (ASSETS)
                </div>
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-100">
                    {bs.assets.map((r) => (
                      <tr key={r.accountId}>
                        <td className="px-4 py-2 font-mono">{r.code}</td>
                        <td className="px-4 py-2">{r.name}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">
                          {formatMoney(r.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-bold">
                  NỢ PHẢI TRẢ & VỐN CHỦ SỞ HỮU
                </div>
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-100">
                    {bs.liabilities.map((r) => (
                      <tr key={r.accountId}>
                        <td className="px-4 py-2 font-mono">{r.code}</td>
                        <td className="px-4 py-2">{r.name}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">
                          {formatMoney(r.balance)}
                        </td>
                      </tr>
                    ))}
                    {bs.equity.map((r) => (
                      <tr key={r.accountId}>
                        <td className="px-4 py-2 font-mono">{r.code}</td>
                        <td className="px-4 py-2">{r.name}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">
                          {formatMoney(r.balance)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-emerald-50/40 font-semibold">
                      <td className="px-4 py-2 font-mono">421</td>
                      <td className="px-4 py-2">Lợi nhuận chưa phân phối kỳ này</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatMoney(bs.currentEarnings)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'trial-balance' && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Mã TK</th>
                  <th className="px-4 py-2.5">Tên tài khoản</th>
                  <th className="px-4 py-2.5 text-right">Phát sinh Nợ</th>
                  <th className="px-4 py-2.5 text-right">Phát sinh Có</th>
                  <th className="px-4 py-2.5 text-right">Số dư</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tb.map((r) => (
                  <tr key={r.accountId}>
                    <td className="px-4 py-2 font-mono font-semibold text-[#714b67]">
                      {r.code}
                    </td>
                    <td className="px-4 py-2">{r.name}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatMoney(r.debit)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatMoney(r.credit)}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums">
                      {formatMoney(r.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'ledger' && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Ngày</th>
                  <th className="px-3 py-2.5">Số chứng từ</th>
                  <th className="px-3 py-2.5">Tài khoản</th>
                  <th className="px-3 py-2.5">Diễn giải</th>
                  <th className="px-3 py-2.5 text-right">Nợ</th>
                  <th className="px-3 py-2.5 text-right">Có</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((l) => (
                  <tr key={l.lineId}>
                    <td className="px-3 py-2">
                      {new Date(l.date).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="px-3 py-2 font-semibold text-[#714b67]">
                      {l.moveCode}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {l.accountCode} - {l.accountName}
                    </td>
                    <td className="px-3 py-2">{l.label}</td>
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
        )}

        {tab === 'aged' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAgedType('receivable')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  agedType === 'receivable'
                    ? 'bg-[#714b67] text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                Tuổi nợ Phải thu (Khách hàng)
              </button>
              <button
                type="button"
                onClick={() => setAgedType('payable')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  agedType === 'payable'
                    ? 'bg-[#714b67] text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                Tuổi nợ Phải trả (Nhà cung cấp)
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Đối tác</th>
                    <th className="px-4 py-2.5 text-right">Trong hạn</th>
                    <th className="px-4 py-2.5 text-right">1-30 ngày</th>
                    <th className="px-4 py-2.5 text-right">31-60 ngày</th>
                    <th className="px-4 py-2.5 text-right">61-90 ngày</th>
                    <th className="px-4 py-2.5 text-right">&gt; 90 ngày</th>
                    <th className="px-4 py-2.5 text-right">Tổng công nợ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aged.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        Không có công nợ tồn đọng.
                      </td>
                    </tr>
                  ) : (
                    aged.map((r) => (
                      <tr key={r.partnerId}>
                        <td className="px-4 py-2 font-semibold">{r.partnerName}</td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatMoney(r.current)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatMoney(r.days1To30)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatMoney(r.days31To60)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatMoney(r.days61To90)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-rose-600">
                          {formatMoney(r.over90)}
                        </td>
                        <td className="px-4 py-2 text-right font-bold text-[#714b67] tabular-nums">
                          {formatMoney(r.total)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
