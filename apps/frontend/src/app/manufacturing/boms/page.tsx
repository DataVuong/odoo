'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  MrpBomDto,
  MrpWorkcenterDto,
  ProductTemplateDto,
} from '@erp/shared';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function ManufacturingBomsPage() {
  const [boms, setBoms] = useState<MrpBomDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [workcenters, setWorkcenters] = useState<MrpWorkcenterDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [productId, setProductId] = useState('');
  const [productQty, setProductQty] = useState(1);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<
    Array<{ componentProductId: string; componentName: string; quantity: number }>
  >([]);
  const [operations, setOperations] = useState<
    Array<{
      workcenterId: string;
      name: string;
      sequence: number;
      durationMinutes: number;
      instructions: string;
    }>
  >([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bomList, prodList, wcList] = await Promise.all([
        apiFetch<MrpBomDto[]>('/manufacturing/boms'),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
        apiFetch<MrpWorkcenterDto[]>('/manufacturing/workcenters').catch(
          () => [],
        ),
      ]);
      setBoms(bomList);
      setProducts(prodList);
      setWorkcenters(wcList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được định mức BOM.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedBom = useMemo(
    () => boms.find((b) => b.id === selectedId) || null,
    [boms, selectedId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return boms;
    return boms.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        (b.productName || '').toLowerCase().includes(q),
    );
  }, [boms, search]);

  const handleCreate = async () => {
    const validLines = lines.filter(
      (l) => l.componentProductId && l.quantity > 0,
    );
    if (!productId || validLines.length === 0) {
      setErrorMsg('Cần chọn Thành phẩm và ít nhất 1 nguyên vật liệu cấu thành.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await apiFetch<MrpBomDto>('/manufacturing/boms', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          productQty: Number(productQty) || 1,
          note: note.trim() || null,
          lines: validLines,
          operations: operations.filter(
            (op) => op.workcenterId && op.name.trim(),
          ),
        }),
      });
      await loadAll();
      setCreating(false);
      setSelectedId(created.id);
      setNoticeMsg(`Đã tạo Định mức ${created.code} (v${created.version}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo định mức BOM.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MrpBomDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã BOM',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'productName',
        header: 'Thành phẩm',
        cell: ({ row }) => (
          <span className="font-medium text-slate-900">
            {row.original.productName || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'version',
        header: 'Phiên bản',
        cell: ({ row }) => (
          <span className="inline-flex rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-[#714b67]">
            v{row.original.version}
          </span>
        ),
      },
      {
        id: 'counts',
        header: 'Cấu thành',
        cell: ({ row }) =>
          `${row.original.lines.length} NVL · ${row.original.operations.length} công đoạn`,
      },
      {
        accessorKey: 'isActive',
        header: 'Hiệu lực',
        cell: ({ row }) =>
          row.original.isActive ? (
            <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
              Đang áp dụng
            </span>
          ) : (
            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              Phiên bản cũ (PLM)
            </span>
          ),
      },
    ],
    [],
  );

  const isFormOpen = creating || Boolean(selectedBom);

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  { label: 'Định mức BOM', onClick: () => setCreating(false) },
                  { label: 'Tạo mới' },
                ]
              : selectedBom
                ? [
                    {
                      label: 'Định mức BOM',
                      onClick: () => setSelectedId(null),
                    },
                    { label: `${selectedBom.code} (v${selectedBom.version})` },
                  ]
                : [{ label: 'Định mức nguyên vật liệu (BOM)' }]
          }
          newLabel="Mới"
          onNew={() => {
            setSelectedId(null);
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setProductId(products[0]?.id || '');
            setProductQty(1);
            setNote('');
            const comp = products[1] || products[0];
            setLines(
              comp
                ? [
                    {
                      componentProductId: comp.id,
                      componentName: comp.name,
                      quantity: 1,
                    },
                  ]
                : [],
            );
            setOperations(
              workcenters[0]
                ? [
                    {
                      workcenterId: workcenters[0].id,
                      name: 'Lắp ráp chính',
                      sequence: 10,
                      durationMinutes: 20,
                      instructions: '',
                    },
                  ]
                : [],
            );
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={isFormOpen ? [] : ['list']}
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
            title="Tạo Định mức nguyên vật liệu (BOM)"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu BOM',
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
                    Thành phẩm *
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku || 'N/A'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Số lượng định mức
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={productQty}
                    onChange={(e) => setProductQty(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Ghi chú kỹ thuật
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            }
            tabs={[
              {
                id: 'lines',
                label: 'Nguyên vật liệu (Components)',
                content: (
                  <div className="space-y-2">
                    {lines.map((l, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <select
                          value={l.componentProductId}
                          onChange={(e) => {
                            const p = products.find(
                              (x) => x.id === e.target.value,
                            );
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      componentProductId: e.target.value,
                                      componentName: p?.name || '',
                                    }
                                  : row,
                              ),
                            );
                          }}
                          className="min-w-[220px] flex-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                        >
                          <option value="">-- Chọn nguyên vật liệu --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={0.01}
                          step={0.5}
                          value={l.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, quantity: Number(e.target.value) }
                                  : row,
                              ),
                            )
                          }
                          className="w-24 rounded border border-slate-300 px-2 py-1.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => [
                          ...prev,
                          {
                            componentProductId: '',
                            componentName: '',
                            quantity: 1,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#714b67]/30 px-3 py-1.5 text-xs font-medium text-[#714b67]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm nguyên vật liệu
                    </button>
                  </div>
                ),
              },
              {
                id: 'ops',
                label: 'Quy trình công đoạn (Operations)',
                content: (
                  <div className="space-y-2">
                    {operations.map((op, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4"
                      >
                        <input
                          type="text"
                          value={op.name}
                          onChange={(e) =>
                            setOperations((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, name: e.target.value } : row,
                              ),
                            )
                          }
                          placeholder="Tên công đoạn"
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        />
                        <select
                          value={op.workcenterId}
                          onChange={(e) =>
                            setOperations((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, workcenterId: e.target.value }
                                  : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        >
                          {workcenters.map((wc) => (
                            <option key={wc.id} value={wc.id}>
                              {wc.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={op.durationMinutes}
                          onChange={(e) =>
                            setOperations((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      durationMinutes: Number(e.target.value),
                                    }
                                  : row,
                              ),
                            )
                          }
                          placeholder="Phút"
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        />
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={op.instructions}
                            onChange={(e) =>
                              setOperations((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, instructions: e.target.value }
                                    : row,
                                ),
                              )
                            }
                            placeholder="Hướng dẫn thao tác"
                            className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setOperations((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="rounded p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setOperations((prev) => [
                          ...prev,
                          {
                            workcenterId: workcenters[0]?.id || '',
                            name: '',
                            sequence: (prev.length + 1) * 10,
                            durationMinutes: 15,
                            instructions: '',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#714b67]/30 px-3 py-1.5 text-xs font-medium text-[#714b67]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm công đoạn
                    </button>
                  </div>
                ),
              },
            ]}
          />
        ) : selectedBom ? (
          <FormViewShell
            title={`${selectedBom.code} — Phiên bản v${selectedBom.version}`}
            subtitle={`Thành phẩm: ${selectedBom.productName} (SL định mức: ${selectedBom.productQty})`}
            actions={[{ label: 'Quay lại', onClick: () => setSelectedId(null) }]}
            leftFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Trạng thái PLM:</dt>
                  <dd className="font-semibold">
                    {selectedBom.isActive ? 'Đang hiệu lực' : 'Đã lưu trữ'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Ghi chú:</dt>
                  <dd>{selectedBom.note || '—'}</dd>
                </div>
              </dl>
            }
            rightFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Số linh kiện:</dt>
                  <dd className="font-semibold">{selectedBom.lines.length}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Số công đoạn:</dt>
                  <dd className="font-semibold">
                    {selectedBom.operations.length}
                  </dd>
                </div>
              </dl>
            }
            tabs={[
              {
                id: 'lines',
                label: 'Nguyên vật liệu',
                content: (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Linh kiện / NVL</th>
                          <th className="px-3 py-2 text-right">
                            Định mức tiêu hao
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedBom.lines.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 font-medium">
                              {l.componentName}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {l.quantity}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ),
              },
              {
                id: 'ops',
                label: 'Quy trình công đoạn',
                content: (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">STT</th>
                          <th className="px-3 py-2">Công đoạn</th>
                          <th className="px-3 py-2">Trạm làm việc</th>
                          <th className="px-3 py-2 text-right">Thời gian</th>
                          <th className="px-3 py-2">Hướng dẫn</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedBom.operations.map((op) => (
                          <tr key={op.id}>
                            <td className="px-3 py-2">{op.sequence}</td>
                            <td className="px-3 py-2 font-medium">{op.name}</td>
                            <td className="px-3 py-2">
                              {op.workcenterName || '—'}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {op.durationMinutes} phút
                            </td>
                            <td className="px-3 py-2 text-xs text-slate-600">
                              {op.instructions || '—'}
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
        ) : (
          <div className="p-4 sm:p-6">
            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải định mức BOM...
              </div>
            ) : (
              <DataListView
                data={filtered}
                columns={columns}
                onRowClick={(row) => setSelectedId(row.id)}
              />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
