'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { ProductCategoryDto, UomDto } from '@erp/shared';
import { AlertTriangle, CheckCircle2, Layers, Scale } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const SIMPLE_NAME_REGEX = /^[\p{L}\s&\-/]+$/u;

const UOM_TYPE_LABELS: Record<UomDto['uomType'], string> = {
  reference: 'Đơn vị gốc',
  bigger: 'Lớn hơn đơn vị gốc',
  smaller: 'Nhỏ hơn đơn vị gốc',
};

export default function ProductCategoriesAndUomsPage() {
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [uoms, setUoms] = useState<UomDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<'categories' | 'uoms'>('categories');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState<'category' | 'uom' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Category form
  const [catName, setCatName] = useState('');
  const [parentId, setParentId] = useState('');

  // UoM form
  const [uomName, setUomName] = useState('');
  const [uomCategory, setUomCategory] = useState('Unit');
  const [uomRatio, setUomRatio] = useState(1);
  const [uomType, setUomType] = useState<UomDto['uomType']>('reference');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [catList, uomList] = await Promise.all([
        apiFetch<ProductCategoryDto[]>('/products/categories'),
        apiFetch<UomDto[]>('/products/uoms'),
      ]);
      setCategories(catList);
      setUoms(uomList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được Danh mục & Đơn vị tính.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, search]);

  const filteredUoms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return uoms;
    return uoms.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.category.toLowerCase().includes(q),
    );
  }, [uoms, search]);

  const handleCreateCategory = async () => {
    const trimmed = catName.trim();
    if (!trimmed) {
      setErrorMsg('Tên danh mục không được để trống.');
      return;
    }
    if (!SIMPLE_NAME_REGEX.test(trimmed)) {
      setErrorMsg(
        'Tên danh mục chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt).',
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch<ProductCategoryDto>('/products/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          parentId: parentId || null,
        }),
      });
      await loadAll();
      setCreating(null);
      setNoticeMsg(`Đã thêm danh mục "${trimmed}".`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo danh mục.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUom = async () => {
    const trimmed = uomName.trim();
    if (!trimmed) {
      setErrorMsg('Tên đơn vị tính không được để trống.');
      return;
    }
    if (!SIMPLE_NAME_REGEX.test(trimmed)) {
      setErrorMsg(
        'Tên đơn vị tính chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt).',
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch<UomDto>('/products/uoms', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          category: uomCategory.trim() || 'Unit',
          ratio: Number(uomRatio) || 1,
          uomType,
        }),
      });
      await loadAll();
      setCreating(null);
      setNoticeMsg(`Đã thêm đơn vị tính "${trimmed}".`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không thể tạo đơn vị tính.',
      );
    } finally {
      setSaving(false);
    }
  };

  const catColumns: ColumnDef<ProductCategoryDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Tên danh mục',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.name}
          </span>
        ),
      },
      {
        id: 'parent',
        header: 'Danh mục cha',
        cell: ({ row }) =>
          row.original.parentId
            ? catMap.get(row.original.parentId) || '—'
            : 'Cấp gốc',
      },
    ],
    [catMap],
  );

  const uomColumns: ColumnDef<UomDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Tên đơn vị tính',
        cell: ({ row }) => (
          <span className="font-semibold text-[#714b67]">
            {row.original.name}
          </span>
        ),
      },
      {
        accessorKey: 'category',
        header: 'Nhóm ĐVT',
      },
      {
        accessorKey: 'uomType',
        header: 'Loại',
        cell: ({ row }) =>
          UOM_TYPE_LABELS[row.original.uomType] || row.original.uomType,
      },
      {
        accessorKey: 'ratio',
        header: 'Tỷ lệ quy đổi',
      },
    ],
    [],
  );

  return (
    <ProtectedShell>
      <div className="flex min-h-[calc(100vh-48px)] flex-col bg-[#f8f6f9]">
        <ControlPanel
          breadcrumbs={
            creating === 'category'
              ? [
                  {
                    label: 'Danh mục & ĐVT',
                    onClick: () => setCreating(null),
                  },
                  { label: 'Tạo danh mục' },
                ]
              : creating === 'uom'
                ? [
                    {
                      label: 'Danh mục & ĐVT',
                      onClick: () => setCreating(null),
                    },
                    { label: 'Tạo đơn vị tính' },
                  ]
                : [{ label: 'Danh mục sản phẩm & Đơn vị tính' }]
          }
          newLabel={
            activeTab === 'categories' ? 'Thêm Danh mục' : 'Thêm Đơn vị tính'
          }
          onNew={() => {
            setErrorMsg(null);
            setNoticeMsg(null);
            if (activeTab === 'categories') {
              setCatName('');
              setParentId('');
              setCreating('category');
            } else {
              setUomName('');
              setUomCategory('Unit');
              setUomRatio(1);
              setUomType('reference');
              setCreating('uom');
            }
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

        {creating === 'category' ? (
          <FormViewShell
            title="Tạo Danh mục sản phẩm mới"
            subtitle="Tên danh mục chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt)"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu danh mục',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleCreateCategory(),
              },
              { label: 'Hủy', onClick: () => setCreating(null) },
            ]}
            leftFields={
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tên danh mục *
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="VD: Thiết bị POS"
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            }
            rightFields={
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Danh mục cha (tùy chọn)
                </label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="">-- Cấp gốc --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            }
          />
        ) : creating === 'uom' ? (
          <FormViewShell
            title="Tạo Đơn vị tính mới (UoM)"
            subtitle="Tên đơn vị tính chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt)"
            actions={[
              {
                label: saving ? 'Đang lưu...' : 'Lưu đơn vị tính',
                variant: 'primary',
                disabled: saving,
                onClick: () => void handleCreateUom(),
              },
              { label: 'Hủy', onClick: () => setCreating(null) },
            ]}
            leftFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tên đơn vị tính *
                  </label>
                  <input
                    type="text"
                    value={uomName}
                    onChange={(e) => setUomName(e.target.value)}
                    placeholder="VD: Hộp, Thùng, Cái, Bộ"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Nhóm đơn vị
                  </label>
                  <input
                    type="text"
                    value={uomCategory}
                    onChange={(e) => setUomCategory(e.target.value)}
                    placeholder="Unit / Weight / Volume"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
            rightFields={
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Loại đơn vị
                  </label>
                  <select
                    value={uomType}
                    onChange={(e) =>
                      setUomType(e.target.value as UomDto['uomType'])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="reference">Đơn vị gốc (Reference)</option>
                    <option value="bigger">Lớn hơn đơn vị gốc</option>
                    <option value="smaller">Nhỏ hơn đơn vị gốc</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tỷ lệ quy đổi
                  </label>
                  <input
                    type="number"
                    min={0.001}
                    step="any"
                    value={uomRatio}
                    onChange={(e) => setUomRatio(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            }
          />
        ) : (
          <div className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('categories')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTab === 'categories'
                    ? 'bg-[#714b67] text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-4 w-4" />
                Danh mục sản phẩm ({categories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('uoms')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTab === 'uoms'
                    ? 'bg-[#714b67] text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Scale className="h-4 w-4" />
                Đơn vị tính ({uoms.length})
              </button>
            </div>

            {loading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Đang tải dữ liệu...
              </div>
            ) : activeTab === 'categories' ? (
              <DataListView data={filteredCategories} columns={catColumns} />
            ) : (
              <DataListView data={filteredUoms} columns={uomColumns} />
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
