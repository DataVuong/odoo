'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  AccountAccountDto,
  AccountJournalDto,
  AccountType,
} from '@erp/shared';
import { Plus } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const TYPE_LABELS: Record<AccountType, string> = {
  asset: 'Tài sản',
  liability: 'Nợ phải trả',
  equity: 'Vốn chủ sở hữu',
  income: 'Doanh thu',
  expense: 'Chi phí',
};

export default function ChartOfAccountsPage() {
  const [accounts, setAccounts] = useState<AccountAccountDto[]>([]);
  const [journals, setJournals] = useState<AccountJournalDto[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('expense');
  const [reconcile, setReconcile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [aList, jList] = await Promise.all([
        apiFetch<AccountAccountDto[]>('/accounting/accounts'),
        apiFetch<AccountJournalDto[]>('/accounting/journals'),
      ]);
      setAccounts(aList);
      setJournals(jList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được hệ thống tài khoản.',
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async () => {
    setErrorMsg(null);
    if (!code.trim() || !name.trim()) {
      setErrorMsg('Vui lòng nhập mã và tên tài khoản.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/accounting/accounts', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          accountType,
          reconcile,
        }),
      });
      setCode('');
      setName('');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không tạo được tài khoản.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedShell>
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="text-sm font-bold text-slate-900">
          Hệ thống Tài khoản Kế toán (TT 200) & Sổ nhật ký
        </h1>
      </div>

      {errorMsg && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {errorMsg}
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-6 overflow-auto p-4 sm:p-6 lg:grid-cols-3">
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              Thêm tài khoản mới
            </h2>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Số hiệu tài khoản *
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="VD: 641"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Tên tài khoản *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Chi phí bán hàng"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Phân loại
                </label>
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {Object.entries(TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={reconcile}
                  onChange={(e) => setReconcile(e.target.checked)}
                />
                Cho phép đối soát công nợ
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCreate()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#714b67] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
              >
                <Plus className="h-4 w-4" /> Thêm tài khoản
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              Sổ nhật ký ({journals.length})
            </h2>
            <ul className="space-y-2 text-xs">
              {journals.map((j) => (
                <li
                  key={j.id}
                  className="flex items-center justify-between rounded border border-slate-100 px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-bold text-[#714b67]">
                      {j.code}
                    </span>{' '}
                    — {j.name}
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] uppercase text-slate-600">
                    {j.journalType}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Số hiệu</th>
                  <th className="px-4 py-2.5">Tên tài khoản</th>
                  <th className="px-4 py-2.5">Nhóm</th>
                  <th className="px-4 py-2.5">Đối soát</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#714b67]">
                      {a.code}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {a.name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {TYPE_LABELS[a.accountType]}
                    </td>
                    <td className="px-4 py-2.5">
                      {a.reconcile ? 'Có' : 'Không'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ProtectedShell>
  );
}
