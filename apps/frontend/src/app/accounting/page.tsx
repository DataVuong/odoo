'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  AccountAccountDto,
  AccountJournalDto,
  AccountMoveDto,
} from '@erp/shared';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

interface DraftEntryLine {
  accountId: string;
  name: string;
  debit: number;
  credit: number;
}

function formatMoney(v: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(v))} ₫`;
}

export default function AccountingJournalEntriesPage() {
  const [moves, setMoves] = useState<AccountMoveDto[]>([]);
  const [accounts, setAccounts] = useState<AccountAccountDto[]>([]);
  const [journals, setJournals] = useState<AccountJournalDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [journalId, setJournalId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftEntryLine[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mList, aList, jList] = await Promise.all([
        apiFetch<AccountMoveDto[]>('/accounting/moves'),
        apiFetch<AccountAccountDto[]>('/accounting/accounts'),
        apiFetch<AccountJournalDto[]>('/accounting/journals'),
      ]);
      setMoves(mList);
      setAccounts(aList);
      setJournals(jList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được sổ nhật ký.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selected = useMemo(
    () => moves.find((m) => m.id === selectedId) ?? null,
    [moves, selectedId],
  );
  const isFormOpen = creating || !!selected;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return moves.filter((m) => {
      if (activeFilters.length > 0 && !activeFilters.includes(m.state)) {
        return false;
      }
      if (!q) return true;
      return (
        m.code.toLowerCase().includes(q) ||
        (m.ref || '').toLowerCase().includes(q) ||
        (m.journalName || '').toLowerCase().includes(q)
      );
    });
  }, [moves, activeFilters, search]);

  const totals = useMemo(() => {
    const debit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const credit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    return { debit, credit, diff: debit - credit };
  }, [lines]);

  const openNew = () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSelectedId(null);
    setCreating(true);
    const misc = journals.find((j) => j.journalType === 'general') || journals[0];
    setJournalId(misc?.id ?? '');
    setRef('');
    setNote('');
    setLines([
      { accountId: accounts[0]?.id ?? '', name: '', debit: 0, credit: 0 },
      { accountId: accounts[1]?.id ?? accounts[0]?.id ?? '', name: '', debit: 0, credit: 0 },
    ]);
  };

  const handleCreate = async () => {
    setErrorMsg(null);
    if (!journalId) {
      setErrorMsg('Vui lòng chọn Sổ nhật ký.');
      return;
    }
    const validLines = lines.filter((l) => l.accountId && l.name.trim());
    if (validLines.length < 2) {
      setErrorMsg('Bút toán kép cần tối thiểu 2 dòng định khoản.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiFetch<AccountMoveDto>('/accounting/moves', {
        method: 'POST',
        body: JSON.stringify({
          journalId,
          invoiceDate: new Date(`${invoiceDate}T00:00:00.000Z`).toISOString(),
          ref: ref.trim() || null,
          note: note.trim() || null,
          lines: validLines.map((l) => ({
            accountId: l.accountId,
            name: l.name.trim(),
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
          })),
          customFields: {},
        }),
      });
      setCreating(false);
      setSelectedId(created.id);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Tạo bút toán thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (id: string, action: 'post' | 'reverse' | 'delete') => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSaving(true);
    try {
      if (action === 'delete') {
        await apiFetch(`/accounting/moves/${id}`, { method: 'DELETE' });
        setSelectedId(null);
      } else if (action === 'reverse') {
        const rev = await apiFetch<AccountMoveDto>(
          `/accounting/moves/${id}/reverse`,
          { method: 'POST' },
        );
        setNoticeMsg(`Đã tạo bút toán đảo cân bằng: ${rev.code}.`);
      } else {
        await apiFetch<AccountMoveDto>(`/accounting/moves/${id}/post`, {
          method: 'POST',
        });
        setNoticeMsg('Đã đăng bút toán vào sổ cái (Nợ = Có).');
      }
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Thao tác thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<AccountMoveDto>[] = [
    {
      accessorKey: 'code',
      header: 'Số bút toán',
      cell: ({ row }) => (
        <span className="font-semibold text-[#714b67]">{row.original.code}</span>
      ),
    },
    {
      accessorKey: 'journalName',
      header: 'Sổ nhật ký',
      cell: ({ row }) => row.original.journalName || '—',
    },
    {
      accessorKey: 'invoiceDate',
      header: 'Ngày ghi sổ',
      cell: ({ row }) => new Date(row.original.invoiceDate).toLocaleDateString('vi-VN'),
    },
    {
      accessorKey: 'ref',
      header: 'Tham chiếu',
      cell: ({ row }) => row.original.ref || '—',
    },
    {
      accessorKey: 'amountTotal',
      header: 'Tổng phát sinh',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(row.original.amountTotal)}
        </span>
      ),
    },
    {
      accessorKey: 'state',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            row.original.state === 'posted'
              ? 'bg-emerald-100 text-emerald-700'
              : row.original.state === 'cancel'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-slate-100 text-slate-700'
          }`}
        >
          {row.original.state === 'posted' && <Lock className="h-3 w-3" />}
          {row.original.state === 'posted'
            ? 'Đã đăng (Khóa)'
            : row.original.state === 'cancel'
              ? 'Đã hủy'
              : 'Nháp'}
        </span>
      ),
    },
  ];

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbs={[
          {
            label: 'Bút toán kế toán',
            onClick: () => {
              setCreating(false);
              setSelectedId(null);
            },
          },
          ...(creating
            ? [{ label: 'Bút toán mới' }]
            : selected
              ? [{ label: selected.code }]
              : []),
        ]}
        newLabel="Mới"
        onNew={openNew}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'draft', label: 'Nháp' },
          { id: 'posted', label: 'Đã đăng' },
          { id: 'cancel', label: 'Đã hủy' },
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
        loading ? (
          <div className="p-6 text-sm text-slate-500">Đang tải bút toán...</div>
        ) : (
          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <DataListView
              data={filtered}
              columns={columns}
              enableCsvExport
              csvFileName="journal-entries.csv"
              onRowClick={(r) => {
                setErrorMsg(null);
                setCreating(false);
                setSelectedId(r.id);
              }}
            />
          </div>
        )
      ) : creating ? (
        <FormViewShell
          title="Tạo bút toán kép mới"
          subtitle="Bắt buộc Tổng Nợ = Tổng Có khi đăng sổ cái"
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'posted', label: 'Đã đăng' },
          ]}
          activeStatus="draft"
          actions={[
            {
              label: saving ? 'Đang lưu...' : 'Lưu nháp',
              variant: 'primary',
              disabled: saving,
              onClick: () => void handleCreate(),
            },
            {
              label: 'Hủy bỏ',
              variant: 'secondary',
              onClick: () => setCreating(false),
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Sổ nhật ký *
                </label>
                <select
                  value={journalId}
                  onChange={(e) => setJournalId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {journals.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.code} - {j.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tham chiếu
                </label>
                <input
                  type="text"
                  value={ref}
                  onChange={(e) => setRef(e.target.value)}
                  placeholder="VD: Kết chuyển chi phí tháng 12"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày ghi sổ
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          }
          tabs={[
            {
              id: 'lines',
              label: 'Định khoản Nợ / Có',
              content: (
                <div className="space-y-3">
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Tài khoản *</th>
                          <th className="px-3 py-2">Diễn giải *</th>
                          <th className="w-36 px-3 py-2 text-right">Nợ (Debit)</th>
                          <th className="w-36 px-3 py-2 text-right">Có (Credit)</th>
                          <th className="w-10 px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((l, idx) => (
                          <tr key={idx}>
                            <td className="px-2 py-1.5">
                              <select
                                value={l.accountId}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx ? { ...x, accountId: e.target.value } : x,
                                    ),
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              >
                                {accounts.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.code} - {a.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={l.name}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx ? { ...x, name: e.target.value } : x,
                                    ),
                                  )
                                }
                                placeholder="Nội dung bút toán..."
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                min={0}
                                value={l.debit}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, debit: Number(e.target.value) }
                                        : x,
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
                                value={l.credit}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, credit: Number(e.target.value) }
                                        : x,
                                    ),
                                  )
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 text-right text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              {lines.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLines((prev) => prev.filter((_, i) => i !== idx))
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => [
                          ...prev,
                          {
                            accountId: accounts[0]?.id ?? '',
                            name: '',
                            debit: 0,
                            credit: 0,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#714b67] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm dòng định khoản
                    </button>
                    <div className="flex items-center gap-4 text-xs font-semibold">
                      <span>Tổng Nợ: {formatMoney(totals.debit)}</span>
                      <span>Tổng Có: {formatMoney(totals.credit)}</span>
                      <span
                        className={
                          Math.abs(totals.diff) < 0.01
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        }
                      >
                        {Math.abs(totals.diff) < 0.01
                          ? '✓ Cân bằng'
                          : `Chênh lệch: ${formatMoney(totals.diff)}`}
                      </span>
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
        />
      ) : selected ? (
        <FormViewShell
          title={selected.code}
          subtitle={
            selected.state === 'posted'
              ? 'Đã ghi sổ cái (Khóa chỉnh sửa — chỉ cho phép Đảo bút toán)'
              : 'Bút toán nháp'
          }
          statuses={[
            { id: 'draft', label: 'Nháp' },
            { id: 'posted', label: 'Đã đăng' },
          ]}
          activeStatus={selected.state}
          chatter={{ resModel: 'account.move', resId: selected.id }}
          actions={[
            ...(selected.state === 'draft'
              ? [
                  {
                    label: 'Đăng bút toán (Post)',
                    variant: 'primary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'post'),
                  },
                  {
                    label: 'Xóa nháp',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'delete'),
                  },
                ]
              : []),
            ...(selected.state === 'posted'
              ? [
                  {
                    label: 'Đảo bút toán (Reverse)',
                    variant: 'secondary' as const,
                    disabled: saving,
                    onClick: () => void runAction(selected.id, 'reverse'),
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
                <span className="text-slate-400">Sổ nhật ký: </span>
                <strong>{selected.journalName}</strong>
              </div>
              <div>
                <span className="text-slate-400">Tham chiếu: </span>
                <span>{selected.ref || '—'}</span>
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400">Ngày ghi sổ: </span>
                <strong>
                  {new Date(selected.invoiceDate).toLocaleDateString('vi-VN')}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Tổng phát sinh: </span>
                <strong className="text-[#714b67]">
                  {formatMoney(selected.amountTotal)}
                </strong>
              </div>
            </div>
          }
          tabs={[
            {
              id: 'lines',
              label: `Định khoản (${selected.lines.length})`,
              content: (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Tài khoản</th>
                        <th className="px-3 py-2">Diễn giải</th>
                        <th className="px-3 py-2 text-right">Nợ (Debit)</th>
                        <th className="px-3 py-2 text-right">Có (Credit)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selected.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="px-3 py-2 font-mono font-semibold">
                            {l.accountCode} - {l.accountName}
                          </td>
                          <td className="px-3 py-2">{l.name}</td>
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
              ),
            },
          ]}
        />
      ) : null}
    </ProtectedShell>
  );
}
