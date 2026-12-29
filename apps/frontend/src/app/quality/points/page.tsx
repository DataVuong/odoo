'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  ProductTemplateDto,
  QualityCheckType,
  QualityPointDto,
} from '@erp/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const OP_LABELS: Record<string, string> = {
  picking_in: 'Nhập kho (IN)',
  picking_out: 'Xuất kho (OUT)',
  manufacturing: 'Sản xuất (MO)',
};

export default function QualityPointsPage() {
  const [points, setPoints] = useState<QualityPointDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [triggerOperation, setTriggerOperation] = useState<
    'picking_in' | 'picking_out' | 'manufacturing'
  >('picking_in');
  const [productId, setProductId] = useState('');
  const [checkType, setCheckType] = useState<QualityCheckType>('measure');
  const [normMin, setNormMin] = useState('0');
  const [normMax, setNormMax] = useState('100');
  const [normUnit, setNormUnit] = useState('g');
  const [instructions, setInstructions] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ptList, prodList] = await Promise.all([
        apiFetch<QualityPointDto[]>('/quality/points'),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setPoints(ptList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được điểm kiểm soát chất lượng.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return points;
    return points.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.productName || '').toLowerCase().includes(q),
    );
  }, [points, search]);

  const handleCreate = async () => {
    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập Tên điểm kiểm soát.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch('/quality/points', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          triggerOperation,
          productId: productId || null,
          checkType,
          normMin: checkType === 'measure' ? Number(normMin) : null,
          normMax: checkType === 'measure' ? Number(normMax) : null,
          normUnit: checkType === 'measure' ? normUnit.trim() || null : null,
          instructions: instructions.trim() || null,
        }),
      });
      await loadAll();
      setCreating(false);
      setNoticeMsg('Đã tạo Điểm kiểm soát chất lượng mới.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không thể tạo điểm kiểm soát.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<QualityPointDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Tên điểm kiểm soát',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.name}
          </span>
        ),
      },
      {
        accessorKey: 'triggerOperation',
        header: 'Kích hoạt khi',
        cell: ({ row }) =>
          OP_LABELS[row.original.triggerOperation] ||
          row.original.triggerOperation,
      },
      {
        accessorKey: 'productName',
        header: 'Sản phẩm áp dụng',
        cell: ({ row }) => row.original.productName || 'Tất cả sản phẩm',
      },
      {
        accessorKey: 'checkType',
        header: 'Loại kiểm tra',
      },
      {
        id: 'norm',
        header: 'Ngưỡng chuẩn',
        cell: ({ row }) =>
          row.original.checkType === 'measure'
            ? `${row.original.normMin ?? '—'} .. ${row.original.normMax ?? '—'} ${row.original.normUnit || ''}`
            : '—',
      },
    ],
    [],
  );

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  {
                    label: 'Điểm kiểm soát QC',
                    onClick: () => setCreating(false),
                  },
                  { label: 'Tạo mới' },
                ]
              : [{ label: 'Điểm kiểm soát chất lượng (Quality Control Points)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setName('');
            setTriggerOperation('picking_in');
            setProductId('');
            setCheckType('measure');
            setNormMin('0');
            setNormMax('100');
            setNormUnit('g');
            setInstructions('');
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={creating ? [] : ['list']}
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
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{noticeMsg}</span>
            </div>
          </div>
        )}

        {creating ? (
          <FormViewShell
            title="Thiết lập Điểm kiểm soát chất lượng"
            subtitle="Tự động sinh phiếu QC và khóa xác nhận chứng từ cho tới khi KCS hoàn tất"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu điểm kiểm soát',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleCreate(),
              },
              { label: 'Hủy', onClick: () => setCreating(false) },
            ]}
            leftFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tên điểm kiểm soát *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Kiểm tra điện áp đầu vào 24V"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Thao tác kích hoạt
                  </label>
                  <select
                    value={triggerOperation}
                    onChange={(e) =>
                      setTriggerOperation(
                        e.target.value as
                          | 'picking_in'
                          | 'picking_out'
                          | 'manufacturing',
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="picking_in">Nhập kho (Picking IN)</option>
                    <option value="picking_out">Xuất kho (Picking OUT)</option>
                    <option value="manufacturing">Sản xuất (MO)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Sản phẩm áp dụng (để trống = toàn bộ)
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">-- Tất cả sản phẩm --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Kiểu kiểm tra
                  </label>
                  <select
                    value={checkType}
                    onChange={(e) =>
                      setCheckType(e.target.value as QualityCheckType)
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="pass_fail">Đạt / Không đạt (Pass/Fail)</option>
                    <option value="measure">Đo thông số (Min–Max)</option>
                    <option value="photo">Chụp ảnh minh chứng</option>
                  </select>
                </div>
                {checkType === 'measure' && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        Min
                      </label>
                      <input
                        type="number"
                        value={normMin}
                        onChange={(e) => setNormMin(e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        Max
                      </label>
                      <input
                        type="number"
                        value={normMax}
                        onChange={(e) => setNormMax(e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        Đơn vị
                      </label>
                      <input
                        type="text"
                        value={normUnit}
                        onChange={(e) => setNormUnit(e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Hướng dẫn kiểm tra
                  </label>
                  <input
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
          />
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải điểm kiểm soát...
              </div>
            ) : (
              <DataListView data={filtered} columns={columns} />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
