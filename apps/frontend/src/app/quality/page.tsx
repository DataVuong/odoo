'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import type { QualityCheckDto } from '@erp/shared';
import { AlertTriangle, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const TYPE_LABELS: Record<string, string> = {
  pass_fail: 'Đạt / Không đạt',
  measure: 'Đo thông số (Min–Max)',
  photo: 'Chụp ảnh minh chứng',
};

export default function QualityChecksPage() {
  const [checks, setChecks] = useState<QualityCheckDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [measuredValue, setMeasuredValue] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [note, setNote] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<QualityCheckDto[]>('/quality/checks');
      setChecks(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được phiếu kiểm tra QC.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selected = useMemo(
    () => checks.find((c) => c.id === selectedId) || null,
    [checks, selectedId],
  );

  useEffect(() => {
    if (!selected) return;
    setMeasuredValue(
      selected.measuredValue != null ? String(selected.measuredValue) : '',
    );
    setPhotoUrl(selected.photoUrl || '');
    setNote(selected.note || '');
  }, [selected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return checks.filter((c) => {
      if (activeFilters.length > 0 && !activeFilters.includes(c.state)) {
        return false;
      }
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        (c.pointName || '').toLowerCase().includes(q) ||
        (c.productName || '').toLowerCase().includes(q) ||
        (c.pickingCode || '').toLowerCase().includes(q)
      );
    });
  }, [checks, search, activeFilters]);

  const handleEvaluate = async (passed?: boolean) => {
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const payload: Record<string, unknown> = {
        note: note.trim() || null,
        photoUrl: photoUrl.trim() || null,
      };
      if (selected.checkType === 'measure') {
        if (!measuredValue.trim() || Number.isNaN(Number(measuredValue))) {
          setErrorMsg('Vui lòng nhập giá trị đo hợp lệ.');
          setSaving(false);
          return;
        }
        payload.measuredValue = Number(measuredValue);
      } else {
        payload.passed = passed ?? true;
      }
      const res = await apiFetch<QualityCheckDto>(
        `/quality/checks/${selected.id}/evaluate`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      await loadAll();
      setNoticeMsg(
        res.state === 'pass'
          ? `Phiếu ${res.code} đạt tiêu chuẩn (PASS). Phiếu kho / Lệnh SX đã được mở khóa!`
          : `Phiếu ${res.code} KHÔNG ĐẠT (FAIL) — Hệ thống đã tự động tạo Cảnh báo chất lượng (Quality Alert)!`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể đánh giá QC.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<QualityCheckDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã QC',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'pointName',
        header: 'Điểm kiểm soát',
        cell: ({ row }) => row.original.pointName || '—',
      },
      {
        accessorKey: 'productName',
        header: 'Sản phẩm',
        cell: ({ row }) => row.original.productName || '—',
      },
      {
        id: 'source',
        header: 'Chứng từ gắn kết',
        cell: ({ row }) =>
          row.original.pickingCode || row.original.productionCode || '—',
      },
      {
        accessorKey: 'checkType',
        header: 'Hình thức',
        cell: ({ row }) =>
          TYPE_LABELS[row.original.checkType] || row.original.checkType,
      },
      {
        id: 'result',
        header: 'Kết quả đo',
        cell: ({ row }) =>
          row.original.measuredValue != null
            ? `${row.original.measuredValue} ${row.original.normUnit || ''}`
            : '—',
      },
      {
        accessorKey: 'state',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const st = row.original.state;
          const cls =
            st === 'pass'
              ? 'bg-emerald-100 text-emerald-800'
              : st === 'fail'
                ? 'bg-rose-100 text-rose-800'
                : 'bg-amber-100 text-amber-800';
          return (
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}
            >
              {st === 'pass' ? 'Đạt (Pass)' : st === 'fail' ? 'Lỗi (Fail)' : 'Chờ kiểm tra'}
            </span>
          );
        },
      },
    ],
    [],
  );

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            selected
              ? [
                  {
                    label: 'Phiếu kiểm tra QC',
                    onClick: () => setSelectedId(null),
                  },
                  { label: selected.code },
                ]
              : [{ label: 'Phiếu kiểm tra chất lượng (Quality Checks)' }]
          }
          searchQuery={search}
          onSearchChange={setSearch}
          filters={[
            { id: 'pending', label: 'Chờ kiểm tra' },
            { id: 'pass', label: 'Đạt (Pass)' },
            { id: 'fail', label: 'Không đạt (Fail)' },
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
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}
        {noticeMsg && (
          <div className="w-full border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{noticeMsg}</span>
              </div>
              <Link
                href="/quality/alerts"
                className="underline hover:text-emerald-950"
              >
                Xem Cảnh báo chất lượng →
              </Link>
            </div>
          </div>
        )}

        {selected ? (
          <FormViewShell
            title={`${selected.code} — ${selected.pointName || 'Kiểm tra QC'}`}
            subtitle={`${selected.productName || '—'} · Chứng từ: ${selected.pickingCode || selected.productionCode || '—'}`}
            statuses={[
              { id: 'pending', label: 'Chờ kiểm tra' },
              { id: 'pass', label: 'Đạt (Pass)' },
              { id: 'fail', label: 'Không đạt (Fail)' },
            ]}
            activeStatus={selected.state}
            actions={[
              ...(selected.checkType === 'measure'
                ? [
                    {
                      label: saving
                        ? 'Đang đánh giá...'
                        : 'Chấm điểm theo thông số đo',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () => void handleEvaluate(),
                    },
                  ]
                : [
                    {
                      label: 'Đạt chuẩn (Pass)',
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () => void handleEvaluate(true),
                    },
                    {
                      label: 'Không đạt (Fail → Tạo Alert)',
                      variant: 'danger' as const,
                      disabled: saving,
                      onClick: () => void handleEvaluate(false),
                    },
                  ]),
              { label: 'Quay lại', onClick: () => setSelectedId(null) },
            ]}
            leftFields={
              <div className="space-y-3">
                <div className="rounded-lg bg-slate-50 p-3 text-sm">
                  <div className="text-xs text-slate-500">Hình thức kiểm tra</div>
                  <div className="font-semibold text-slate-900">
                    {TYPE_LABELS[selected.checkType]}
                  </div>
                  {selected.checkType === 'measure' && (
                    <div className="mt-1 text-xs text-[#714b67]">
                      Ngưỡng cho phép: {selected.normMin ?? '—'} →{' '}
                      {selected.normMax ?? '—'} {selected.normUnit || ''}
                    </div>
                  )}
                </div>

                {selected.checkType === 'measure' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Giá trị đo thực tế ({selected.normUnit || 'đơn vị'}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={measuredValue}
                      onChange={(e) => setMeasuredValue(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                )}

                {selected.checkType === 'photo' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      URL ảnh minh chứng
                    </label>
                    <input
                      type="text"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                )}
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Ghi chú KCS / Kết luận
                  </label>
                  <textarea
                    rows={4}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi nhận tình trạng ngoại quan, sai số đo..."
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                {selected.state === 'fail' && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      Phiếu không đạt đã sinh Cảnh báo chất lượng trong mục{' '}
                      <Link href="/quality/alerts" className="font-semibold underline">
                        Cảnh báo chất lượng
                      </Link>
                      .
                    </span>
                  </div>
                )}
                {selected.state === 'pending' && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Phiếu đang khóa chứng từ kho/sản xuất liên kết cho tới khi
                      được đánh giá.
                    </span>
                  </div>
                )}
              </div>
            }
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải phiếu kiểm tra QC...
              </div>
            ) : (
              <DataListView
                data={filtered}
                columns={columns}
                onRowClick={(row) => {
                  setErrorMsg(null);
                  setNoticeMsg(null);
                  setSelectedId(row.id);
                }}
              />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
