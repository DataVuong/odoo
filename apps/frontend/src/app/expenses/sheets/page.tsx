'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { ExpenseSheetState, HrExpenseSheetDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const STATE_LABELS: Record<ExpenseSheetState, string> = {
  draft: 'Nháp',
  submitted: 'Đã nộp',
  approved: 'Đã duyệt',
  posted: 'Đã đăng kế toán',
  paid: 'Đã hoàn tiền',
  refused: 'Từ chối',
};

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function ExpenseSheetsPage() {
  const [sheets, setSheets] = useState<HrExpenseSheetDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<HrExpenseSheetDto[]>('/expenses/sheets');
      setSheets(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được bảng kê chi phí.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selected = useMemo(
    () => sheets.find((s) => s.id === selectedId) ?? null,
    [sheets, selectedId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sheets.filter((s) => {
      if (activeFilters.length > 0 && !activeFilters.includes(s.state)) {
        return false;
      }
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
      );
    });
  }, [sheets, activeFilters, search]);

  const runAction = async (
    id: string,
    action: 'submit' | 'approve' | 'refuse' | 'post' | 'pay',
  ) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSaving(true);
    try {
      await apiFetch(`/expenses/sheets/${id}/${action}`, { method: 'POST' });
      setNoticeMsg('Đã cập nhật trạng thái bảng kê chi phí.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Thao tác thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<HrExpenseSheetDto>[] = [
    {
      accessorKey: 'code',
      header: 'Mã bảng kê',
      cell: ({ row }) => (
        <span className="font-semibold text-[#714b67]">{row.original.code}</span>
      ),
    },
    { accessorKey: 'name', header: 'Tên bảng kê' },
    {
      id: 'count',
      header: 'Số khoản chi',
      cell: ({ row }) => `${row.original.expenses.length} khoản`,
    },
    {
      accessorKey: 'totalAmount',
      header: 'Tổng tiền',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(row.original.totalAmount)}
        </span>
      ),
    },
    {
      accessorKey: 'state',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
          {STATE_LABELS[row.original.state]}
        </span>
      ),
    },
  ];

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbs={[
          { label: 'Bảng kê duyệt chi', onClick: () => setSelectedId(null) },
          ...(selected ? [{ label: selected.code }] : []),
        ]}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'draft', label: 'Nháp' },
          { id: 'submitted', label: 'Chờ duyệt' },
          { id: 'approved', label: 'Đã duyệt' },
          { id: 'posted', label: 'Đã đăng kế toán' },
          { id: 'paid', label: 'Đã hoàn tiền' },
        ]}
        activeFilters={activeFilters}
        onToggleFilter={(id) =>
          setActiveFilters((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          )
        }
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        enabledViews={selected ? [] : ['list']}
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

      {!selected ? (
        loading ? (
          <div className="p-6 text-sm text-slate-500">Đang tải...</div>
        ) : (
          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <DataListView
              data={filtered}
              columns={columns}
              onRowClick={(r) => setSelectedId(r.id)}
            />
          </div>
        )
      ) : (
        <FormViewShell
          title={selected.code}
          subtitle={selected.name}
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'submitted', label: 'Đã nộp' },
            { id: 'approved', label: 'Quản lý duyệt' },
            { id: 'posted', label: 'Đăng kế toán' },
            { id: 'paid', label: 'Đã hoàn tiền' },
          ]}
          activeStatus={selected.state}
          chatter={{ resModel: 'hr.expense.sheet', resId: selected.id }}
          actions={[
            ...(selected.state === 'draft'
              ? [
                  {
                    label: 'Nộp duyệt',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'submit'),
                  },
                ]
              : []),
            ...(selected.state === 'submitted'
              ? [
                  {
                    label: 'Quản lý phê duyệt',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'approve'),
                  },
                  {
                    label: 'Từ chối',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'refuse'),
                  },
                ]
              : []),
            ...(selected.state === 'approved'
              ? [
                  {
                    label: 'Kế toán đăng bút toán',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'post'),
                  },
                ]
              : []),
            ...(selected.state === 'posted'
              ? [
                  {
                    label: 'Hoàn tiền nhân viên',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'pay'),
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
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400">Tên bảng kê: </span>
                <strong>{selected.name}</strong>
              </div>
              <div>
                <span className="text-slate-400">Ghi chú: </span>
                <span>{selected.note || '—'}</span>
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400">Tổng tiền: </span>
                <strong className="text-sm text-[#714b67]">
                  {formatMoney(selected.totalAmount)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Bút toán kế toán: </span>
                <strong>
                  {selected.accountingMoveId ? 'Đã ghi sổ cái' : 'Chưa đăng'}
                </strong>
              </div>
            </div>
          }
          tabs={[
            {
              id: 'items',
              label: `Chi tiết khoản chi (${selected.expenses.length})`,
              content: (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Nội dung</th>
                        <th className="px-3 py-2">Danh mục</th>
                        <th className="px-3 py-2">Nguồn chi</th>
                        <th className="px-3 py-2 text-right">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selected.expenses.map((e) => (
                        <tr key={e.id}>
                          <td className="px-3 py-2 font-medium">{e.name}</td>
                          <td className="px-3 py-2">{e.category}</td>
                          <td className="px-3 py-2">
                            {e.paidBy === 'employee' ? 'NV tự ứng' : 'Công ty trả'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatMoney(e.amount)}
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
      )}
    </ProtectedShell>
  );
}
