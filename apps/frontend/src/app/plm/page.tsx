'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  EcoChangeItem,
  EcoStage,
  MrpBomDto,
  MrpEcoDto,
  ProductTemplateDto,
} from '@erp/shared';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Plus,
  Trash2,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  KanbanBoardView,
  type ErpViewMode,
  type KanbanColumn,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const STAGE_META: Array<{
  id: EcoStage;
  title: string;
  accent: 'slate' | 'sky' | 'amber' | 'emerald';
}> = [
  { id: 'new', title: 'Mới đề xuất', accent: 'slate' },
  { id: 'in_review', title: 'Đang thẩm định', accent: 'sky' },
  { id: 'approved', title: 'Đã phê duyệt', accent: 'amber' },
  { id: 'applied', title: 'Đã áp dụng BOM mới', accent: 'emerald' },
];

export default function PlmPage() {
  const [ecos, setEcos] = useState<MrpEcoDto[]>([]);
  const [boms, setBoms] = useState<MrpBomDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('kanban');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [bomId, setBomId] = useState('');
  const [description, setDescription] = useState('');
  const [changes, setChanges] = useState<EcoChangeItem[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ecoList, bomList, prodList] = await Promise.all([
        apiFetch<MrpEcoDto[]>('/plm/ecos'),
        apiFetch<MrpBomDto[]>('/manufacturing/boms').catch(() => []),
        apiFetch<ProductTemplateDto[]>('/products').catch(() => []),
      ]);
      setEcos(ecoList);
      setBoms(bomList);
      setProducts(prodList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu PLM.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeBoms = useMemo(() => boms.filter((b) => b.isActive), [boms]);
  const selectedEco = useMemo(
    () => ecos.find((e) => e.id === selectedId) || null,
    [ecos, selectedId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ecos;
    return ecos.filter(
      (e) =>
        e.code.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        (e.productName || '').toLowerCase().includes(q),
    );
  }, [ecos, search]);

  const kanbanColumns: KanbanColumn<MrpEcoDto>[] = useMemo(
    () =>
      STAGE_META.map((s) => ({
        id: s.id,
        title: s.title,
        accentColor: s.accent,
        items: filtered.filter((e) => e.stage === s.id),
      })),
    [filtered],
  );

  const handleMoveStage = async (ecoId: string, toStage: string) => {
    if (toStage === 'applied') {
      await handleApplyEco(ecoId);
      return;
    }
    setErrorMsg(null);
    try {
      await apiFetch(`/plm/ecos/${ecoId}/move-stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: toStage }),
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể chuyển giai đoạn ECO.',
      );
    }
  };

  const handleApplyEco = async (ecoId: string) => {
    setSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await apiFetch<{ newBomVersion: number; eco: MrpEcoDto }>(
        `/plm/ecos/${ecoId}/apply`,
        { method: 'POST' },
      );
      await loadAll();
      setNoticeMsg(
        `Đã áp dụng ECO thành công! BOM đã được nâng lên phiên bản v${res.newBomVersion} và tự động lưu trữ bản cũ.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể áp dụng ECO.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    const validChanges = changes.filter(
      (c) => c.componentProductId && c.componentName.trim(),
    );
    if (!name.trim() || !bomId || validChanges.length === 0) {
      setErrorMsg(
        'Vui lòng nhập Tên ECO, chọn BOM và ít nhất 1 thay đổi linh kiện.',
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await apiFetch<MrpEcoDto>('/plm/ecos', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          bomId,
          ecoType: 'bom_change',
          description: description.trim() || null,
          proposedChanges: validChanges,
        }),
      });
      await loadAll();
      setCreating(false);
      setSelectedId(created.id);
      setNoticeMsg(`Đã tạo Yêu cầu thay đổi kỹ thuật ${created.code}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo ECO.',
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MrpEcoDto>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã ECO',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.code}
          </span>
        ),
      },
      { accessorKey: 'name', header: 'Tiêu đề thay đổi' },
      {
        id: 'bom',
        header: 'BOM mục tiêu',
        cell: ({ row }) =>
          `${row.original.bomCode || '—'} (v${row.original.bomVersion ?? 1})`,
      },
      {
        accessorKey: 'productName',
        header: 'Thành phẩm',
        cell: ({ row }) => row.original.productName || '—',
      },
      {
        accessorKey: 'stage',
        header: 'Giai đoạn',
        cell: ({ row }) => {
          const meta = STAGE_META.find((s) => s.id === row.original.stage);
          return meta?.title || row.original.stage;
        },
      },
    ],
    [],
  );

  const isFormOpen = creating || Boolean(selectedEco);

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating
              ? [
                  { label: 'PLM / ECO', onClick: () => setCreating(false) },
                  { label: 'Tạo ECO mới' },
                ]
              : selectedEco
                ? [
                    {
                      label: 'PLM / ECO',
                      onClick: () => setSelectedId(null),
                    },
                    { label: selectedEco.code },
                  ]
                : [{ label: 'PLM — Yêu cầu thay đổi kỹ thuật (ECO)' }]
          }
          newLabel="Đề xuất ECO"
          onNew={() => {
            setSelectedId(null);
            setCreating(true);
            setErrorMsg(null);
            setNoticeMsg(null);
            setName('');
            const firstBom = activeBoms[0] || boms[0];
            setBomId(firstBom?.id || '');
            setDescription('');
            const firstComp = firstBom?.lines[0];
            setChanges(
              firstComp
                ? [
                    {
                      action: 'update',
                      componentProductId: firstComp.componentProductId,
                      componentName: firstComp.componentName,
                      oldQty: firstComp.quantity,
                      newQty: firstComp.quantity + 1,
                    },
                  ]
                : [],
            );
          }}
          searchQuery={search}
          onSearchChange={setSearch}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          enabledViews={isFormOpen ? [] : ['kanban', 'list']}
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
            title="Đề xuất Thay đổi Kỹ thuật (ECO)"
            subtitle="Thay đổi cấu trúc BOM có kiểm soát phiên bản (v1 → v2)"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Tạo ECO',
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
                    Tên yêu cầu ECO *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Nâng cấp định mức vật tư gói POS v2"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Định mức BOM áp dụng *
                  </label>
                  <select
                    value={bomId}
                    onChange={(e) => setBomId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    {activeBoms.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} (v{b.version}) — {b.productName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            }
            rightFields={
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Lý do / Mô tả thay đổi kỹ thuật
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            }
            tabs={[
              {
                id: 'diff',
                label: 'Danh sách thay đổi BOM (Diff)',
                content: (
                  <div className="space-y-2">
                    {changes.map((c, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5"
                      >
                        <select
                          value={c.action}
                          onChange={(e) =>
                            setChanges((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      action: e.target.value as
                                        | 'add'
                                        | 'update'
                                        | 'remove',
                                    }
                                  : row,
                              ),
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        >
                          <option value="update">Sửa SL</option>
                          <option value="add">Thêm NVL</option>
                          <option value="remove">Xóa NVL</option>
                        </select>
                        <select
                          value={c.componentProductId}
                          onChange={(e) => {
                            const p = products.find(
                              (x) => x.id === e.target.value,
                            );
                            setChanges((prev) =>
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
                          className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        >
                          <option value="">-- Chọn linh kiện --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={0}
                          value={c.oldQty ?? 0}
                          onChange={(e) =>
                            setChanges((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, oldQty: Number(e.target.value) }
                                  : row,
                              ),
                            )
                          }
                          placeholder="SL cũ"
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        />
                        <ArrowRight className="h-4 w-4 text-slate-400" />
                        <input
                          type="number"
                          min={0}
                          value={c.newQty ?? 0}
                          onChange={(e) =>
                            setChanges((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, newQty: Number(e.target.value) }
                                  : row,
                              ),
                            )
                          }
                          placeholder="SL mới"
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setChanges((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setChanges((prev) => [
                          ...prev,
                          {
                            action: 'add',
                            componentProductId: '',
                            componentName: '',
                            oldQty: 0,
                            newQty: 1,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#714b67]/30 px-3 py-1.5 text-xs font-medium text-[#714b67]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm thay đổi
                    </button>
                  </div>
                ),
              },
            ]}
          />
        ) : selectedEco ? (
          <FormViewShell
            title={`${selectedEco.code} — ${selectedEco.name}`}
            subtitle={`BOM gốc: ${selectedEco.bomCode} (v${selectedEco.bomVersion ?? 1}) · ${selectedEco.productName || ''}`}
            statuses={STAGE_META.map((s) => ({ id: s.id, label: s.title }))}
            activeStatus={selectedEco.stage}
            actions={[
              ...(selectedEco.stage !== 'applied'
                ? [
                    {
                      label: saving
                        ? 'Đang nâng phiên bản...'
                        : `Áp dụng ECO (Nâng BOM lên v${(selectedEco.bomVersion ?? 1) + 1})`,
                      variant: 'primary' as const,
                      disabled: saving,
                      onClick: () => void handleApplyEco(selectedEco.id),
                    },
                  ]
                : []),
              ...(selectedEco.stage === 'new'
                ? [
                    {
                      label: 'Chuyển thẩm định',
                      onClick: () =>
                        void handleMoveStage(selectedEco.id, 'in_review'),
                    },
                  ]
                : []),
              ...(selectedEco.stage === 'in_review'
                ? [
                    {
                      label: 'Phê duyệt ECO',
                      onClick: () =>
                        void handleMoveStage(selectedEco.id, 'approved'),
                    },
                  ]
                : []),
              { label: 'Quay lại', onClick: () => setSelectedId(null) },
            ]}
            leftFields={
              <div className="space-y-2 text-sm">
                <div className="text-slate-500">Mô tả kỹ thuật:</div>
                <p className="rounded-lg bg-slate-50 p-3 text-slate-800">
                  {selectedEco.description || 'Không có mô tả chi tiết.'}
                </p>
              </div>
            }
            rightFields={
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Thành phẩm:</dt>
                  <dd className="font-semibold">{selectedEco.productName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Phiên bản BOM gốc:</dt>
                  <dd className="font-semibold">
                    v{selectedEco.bomVersion ?? 1}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Trạng thái áp dụng:</dt>
                  <dd className="font-semibold text-emerald-700">
                    {selectedEco.stage === 'applied'
                      ? 'Đã tạo phiên bản BOM mới'
                      : 'Chưa áp dụng'}
                  </dd>
                </div>
              </dl>
            }
            tabs={[
              {
                id: 'diff',
                label: `So sánh thay đổi BOM (${selectedEco.proposedChanges.length})`,
                content: (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Hành động</th>
                          <th className="px-3 py-2">Nguyên vật liệu</th>
                          <th className="px-3 py-2 text-right">Định mức cũ</th>
                          <th className="px-3 py-2 text-right">Định mức mới</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedEco.proposedChanges.map((ch, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                  ch.action === 'add'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : ch.action === 'remove'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {ch.action === 'add'
                                  ? '+ Thêm mới'
                                  : ch.action === 'remove'
                                    ? '- Loại bỏ'
                                    : '~ Điều chỉnh'}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-medium">
                              {ch.componentName}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-500 line-through">
                              {ch.oldQty ?? 0}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-700">
                              {ch.newQty ?? 0}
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
                Đang tải danh sách ECO...
              </div>
            ) : viewMode === 'kanban' ? (
              <KanbanBoardView
                columns={kanbanColumns}
                onMoveCard={(itemId, toCol) =>
                  void handleMoveStage(itemId, toCol)
                }
                onCardClick={(item) => setSelectedId(item.id)}
                renderCard={(item) => (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#714b67]">
                      <span className="font-semibold">{item.code}</span>
                      <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 font-medium">
                        <GitBranch className="h-3 w-3" /> v
                        {item.bomVersion ?? 1}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.productName || item.bomCode} ·{' '}
                      {item.proposedChanges.length} thay đổi
                    </div>
                  </div>
                )}
              />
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
