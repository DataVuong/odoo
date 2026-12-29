'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  AccountJournalDto,
  AccountMoveDto,
  BankStatementDto,
} from '@erp/shared';
import { CheckCircle2, Sparkles, Upload } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const SAMPLE_CSV = `date,label,partner,amount,ref
2026-12-29,Khach hang chuyen khoan INV/2026/00001,Cong ty Sao Viet,39080000,INV/2026/00001
2026-12-29,Phi duy tri tai khoan ngan hang,Vietcombank,-66000,VCB-FEE-12`;

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function BankReconciliationPage() {
  const [statements, setStatements] = useState<BankStatementDto[]>([]);
  const [journals, setJournals] = useState<AccountJournalDto[]>([]);
  const [invoices, setInvoices] = useState<AccountMoveDto[]>([]);
  const [name, setName] = useState('Sao kê ngân hàng tháng 12/2026');
  const [journalId, setJournalId] = useState('');
  const [balanceStart, setBalanceStart] = useState<number>(500000000);
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [sList, jList, invList] = await Promise.all([
        apiFetch<BankStatementDto[]>('/accounting/bank-statements'),
        apiFetch<AccountJournalDto[]>('/accounting/journals'),
        apiFetch<AccountMoveDto[]>('/invoicing/moves?state=posted').catch(() => []),
      ]);
      setStatements(sList);
      setJournals(jList);
      setInvoices(invList);
      const bankJ = jList.find((j) => j.journalType === 'bank') || jList[0];
      if (bankJ) setJournalId((prev) => prev || bankJ.id);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được sao kê ngân hàng.',
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleImport = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    if (!journalId || !csvContent.trim()) {
      setErrorMsg('Vui lòng chọn sổ ngân hàng và nhập nội dung CSV.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/accounting/bank-statements/import', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim() || 'Sao kê ngân hàng',
          journalId,
          balanceStart: Number(balanceStart) || 0,
          csvContent,
        }),
      });
      setNoticeMsg('Đã import sao kê CSV thành công.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Import CSV thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoReconcile = async (id: string) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await apiFetch(`/accounting/bank-statements/${id}/auto-reconcile`, {
        method: 'POST',
      });
      setNoticeMsg('Đã chạy khớp tự động giao dịch sao kê với thanh toán/hóa đơn.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Đối soát tự động lỗi.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualMatch = async (lineId: string, moveId: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/accounting/bank-statements/lines/${lineId}/reconcile`, {
        method: 'POST',
        body: JSON.stringify({ matchedMoveId: moveId || null }),
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Khớp thủ công thất bại.');
    }
  };

  return (
    <ProtectedShell>
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="text-sm font-bold text-slate-900">
          Đối soát Sao kê Ngân hàng (CSV Import & Auto-Reconcile)
        </h1>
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

      <div className="grid flex-1 grid-cols-1 gap-6 overflow-auto p-4 sm:p-6 lg:grid-cols-3">
        {/* Import CSV Panel */}
        <div className="h-fit rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Import sao kê CSV</h2>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Tên bảng sao kê
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Sổ ngân hàng
            </label>
            <select
              value={journalId}
              onChange={(e) => setJournalId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            >
              {journals.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.code} - {j.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Số dư đầu kỳ (VND)
            </label>
            <input
              type="number"
              value={balanceStart}
              onChange={(e) => setBalanceStart(Number(e.target.value))}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Dữ liệu CSV (date,label,partner,amount,ref)
            </label>
            <textarea
              rows={6}
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
              className="w-full rounded-md border border-slate-300 p-2 font-mono text-[11px]"
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleImport()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#714b67] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
          >
            <Upload className="h-3.5 w-3.5" /> Import Sao kê CSV
          </button>
        </div>

        {/* Statements List */}
        <div className="space-y-4 lg:col-span-2">
          {statements.map((st) => (
            <div
              key={st.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{st.name}</h3>
                  <p className="text-[11px] text-slate-500">
                    Đầu kỳ: {formatMoney(st.balanceStart)} → Cuối kỳ:{' '}
                    <strong>{formatMoney(st.balanceEnd)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAutoReconcile(st.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Khớp tự động
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Ngày</th>
                      <th className="px-4 py-2">Diễn giải</th>
                      <th className="px-4 py-2">Ref</th>
                      <th className="px-4 py-2 text-right">Số tiền</th>
                      <th className="px-4 py-2">Đối soát</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {st.lines.map((ln) => (
                      <tr key={ln.id}>
                        <td className="px-4 py-2 whitespace-nowrap">
                          {new Date(ln.date).toLocaleDateString('vi-VN')}
                        </td>
                        <td className="px-4 py-2">
                          <div className="font-medium text-slate-900">{ln.label}</div>
                          {ln.partnerName && (
                            <div className="text-[11px] text-slate-400">
                              {ln.partnerName}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2 font-mono text-[11px]">
                          {ln.ref || '—'}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-semibold tabular-nums ${
                            ln.amount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {formatMoney(ln.amount)}
                        </td>
                        <td className="px-4 py-2">
                          {ln.isReconciled ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Đã khớp
                            </span>
                          ) : (
                            <select
                              value={ln.matchedMoveId || ''}
                              onChange={(e) =>
                                void handleManualMatch(ln.id, e.target.value)
                              }
                              className="rounded border border-slate-200 px-2 py-1 text-[11px]"
                            >
                              <option value="">-- Khớp thủ công --</option>
                              {invoices.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.code} ({formatMoney(inv.amountTotal)})
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ProtectedShell>
  );
}
