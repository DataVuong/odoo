'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { ExpensePaidBy, ExpenseState, HrExpenseDto } from '@erp/shared';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

const STATE_LABELS: Record<ExpenseState, string> = {
  draft: 'Nháp',
  reported: 'Đã gom bảng kê',
  approved: 'Đã duyệt',
  done: 'Đã hoàn tiền',
  refused: 'Từ chối',
};

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<HrExpenseDto[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Công tác phí');
  const [amount, setAmount] = useState<number>(0);
  const [paidBy, setPaidBy] = useState<ExpensePaidBy>('employee');
  const [description, setDescription] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const list = await apiFetch<HrExpenseDto[]>('/expenses');
      setExpenses(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được danh sách chi phí.',
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    if (!name.trim() || Number(amount) <= 0) {
      setErrorMsg('Vui lòng nhập tên chi phí và số tiền lớn hơn 0.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/expenses', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          amount: Number(amount),
          paidBy,
          description: description.trim() || null,
        }),
      });
      setName('');
      setAmount(0);
      setDescription('');
      setNoticeMsg('Đã tạo phiếu chi phí mới.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không tạo được chi phí.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSheet = async () => {
    if (selectedIds.length === 0) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const created = await apiFetch<{ code: string }>('/expenses/sheets', {
        method: 'POST',
        body: JSON.stringify({
          name: sheetName.trim() || `Bảng kê chi phí (${selectedIds.length} khoản)`,
          expenseIds: selectedIds,
        }),
      });
      setSelectedIds([]);
      setSheetName('');
      setNoticeMsg(
        `Đã gom thành Bảng kê ${created.code}. Chuyển sang tab "Bảng kê duyệt chi" để nộp duyệt.`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không tạo được bảng kê.');
    } finally {
      setSaving(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="text-sm font-bold text-slate-900">
          Phiếu Chi phí Nhân viên ({expenses.length})
        </h1>
        <Link
          href="/expenses/sheets"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#714b67] hover:bg-slate-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Bảng kê duyệt chi
        </Link>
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
        {/* Create Expense Form */}
        <div className="h-fit rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Tạo phiếu chi phí mới</h2>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Nội dung chi *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Taxi gặp khách hàng"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Danh mục
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
              >
                <option value="Công tác phí">Công tác phí</option>
                <option value="Tiếp khách">Tiếp khách</option>
                <option value="Văn phòng phẩm">Văn phòng phẩm</option>
                <option value="Phần mềm & Công cụ">Phần mềm & Công cụ</option>
                <option value="Khác">Khác</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Số tiền (VND) *
              </label>
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Nguồn chi trả
            </label>
            <select
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value as ExpensePaidBy)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="employee">Nhân viên tự ứng (cần hoàn tiền)</option>
              <option value="company">Công ty thanh toán trực tiếp</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Ghi chú / Chứng từ
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleCreate()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#714b67] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
          >
            <Plus className="h-4 w-4" /> Thêm phiếu chi phí
          </button>
        </div>

        {/* Expenses Table + Group to Sheet */}
        <div className="space-y-3 lg:col-span-2">
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#714b67]/30 bg-[#714b67]/5 p-3">
              <span className="text-xs font-semibold text-[#714b67]">
                Đã chọn {selectedIds.length} phiếu chi phí nháp
              </span>
              <input
                type="text"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                placeholder="Tên bảng kê (tùy chọn)..."
                className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCreateSheet()}
                className="rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
              >
                Gom thành Bảng kê duyệt chi
              </button>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-10 px-3 py-2.5" />
                  <th className="px-3 py-2.5">Nội dung chi</th>
                  <th className="px-3 py-2.5">Danh mục</th>
                  <th className="px-3 py-2.5">Hình thức</th>
                  <th className="px-3 py-2.5 text-right">Số tiền</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e) => {
                  const canSelect = e.state === 'draft' && !e.sheetId;
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center">
                        {canSelect && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(e.id)}
                            onChange={() => toggleSelect(e.id)}
                          />
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{e.name}</div>
                        {e.description && (
                          <div className="text-[11px] text-slate-500">
                            {e.description}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{e.category}</td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {e.paidBy === 'employee' ? 'NV tự ứng' : 'Công ty trả'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {formatMoney(e.amount)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {STATE_LABELS[e.state]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ProtectedShell>
  );
}
