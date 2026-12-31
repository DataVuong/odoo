'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import type { ProductCategoryDto, UomDto } from '@erp/shared';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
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

function ProductCategoriesAndUomsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab') === 'uoms' ? 'uoms' : 'categories';

  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [uoms, setUoms] = useState<UomDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<'categories' | 'uoms'>(urlTab);

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  const changeTab = (next: 'categories' | 'uoms') => {
    setActiveTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'categories') params.delete('tab');
    else params.set('tab', next);
    const qs = params.toString();
    router.replace(qs ? `/products/categories?${qs}` : '/products/categories', {
      scroll: false,
    });
  };
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [creating, setCreating] = useState<'category' | 'uom' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Category form
  const [catName, setCatName] = useState('');
  const [parentId, setParentId] = useState('');
  const [expandedCatIds, setExpandedCatIds] = useState<string[]>([]);

  const toggleExpandCat = (id: string) => {
    setExpandedCatIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // Edit / Delete Category modal
  const [editingCat, setEditingCat] = useState<ProductCategoryDto | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editParentId, setEditParentId] = useState('');
  const [editCatError, setEditCatError] = useState<string | null>(null);

  const openEditCategory = (cat: ProductCategoryDto) => {
    setEditCatError(null);
    setEditCatName(cat.name);
    setEditParentId(cat.parentId ?? '');
    setEditingCat(cat);
  };

  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    const trimmed = editCatName.trim();
    if (!trimmed) {
      setEditCatError('Tên danh mục không được để trống.');
      return;
    }
    if (!SIMPLE_NAME_REGEX.test(trimmed)) {
      setEditCatError(
        'Tên danh mục chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt).',
      );
      return;
    }
    setSaving(true);
    setEditCatError(null);
    try {
      await apiFetch<ProductCategoryDto>(
        `/products/categories/${editingCat.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: trimmed,
            parentId: editParentId || null,
          }),
        },
      );
      setEditingCat(null);
      await loadAll();
      setNoticeMsg(`Đã cập nhật danh mục "${trimmed}".`);
    } catch (err) {
      setEditCatError(
        err instanceof ApiError ? err.message : 'Không cập nhật được danh mục.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!editingCat) return;
    if (!window.confirm(`Xóa danh mục "${editingCat.name}"?`)) return;
    setSaving(true);
    setEditCatError(null);
    try {
      await apiFetch(`/products/categories/${editingCat.id}`, {
        method: 'DELETE',
      });
      const deletedName = editingCat.name;
      setEditingCat(null);
      await loadAll();
      setNoticeMsg(`Đã xóa danh mục "${deletedName}".`);
    } catch (err) {
      setEditCatError(
        err instanceof ApiError ? err.message : 'Không thể xóa danh mục.',
      );
    } finally {
      setSaving(false);
    }
  };

  // UoM form
  const [uomName, setUomName] = useState('');
  const [uomCategory, setUomCategory] = useState('Unit');
  const [uomRatio, setUomRatio] = useState(1);
  const [uomType, setUomType] = useState<UomDto['uomType']>('reference');

  // Edit / Delete UoM modal
  const [editingUom, setEditingUom] = useState<UomDto | null>(null);
  const [editUomName, setEditUomName] = useState('');
  const [editUomCategory, setEditUomCategory] = useState('Unit');
  const [editUomRatio, setEditUomRatio] = useState(1);
  const [editUomType, setEditUomType] = useState<UomDto['uomType']>('reference');
  const [editUomError, setEditUomError] = useState<string | null>(null);

  const openEditUom = (u: UomDto) => {
    setEditUomError(null);
    setEditUomName(u.name);
    setEditUomCategory(u.category);
    setEditUomRatio(u.ratio);
    setEditUomType(u.uomType);
    setEditingUom(u);
  };

  const handleUpdateUom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUom) return;
    const trimmed = editUomName.trim();
    if (!trimmed) {
      setEditUomError('Tên đơn vị tính không được để trống.');
      return;
    }
    if (!SIMPLE_NAME_REGEX.test(trimmed)) {
      setEditUomError(
        'Tên đơn vị tính chỉ được nhập chữ (không chứa số hoặc ký tự đặc biệt).',
      );
      return;
    }
    setSaving(true);
    setEditUomError(null);
    try {
      await apiFetch<UomDto>(`/products/uoms/${editingUom.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: trimmed,
          category: editUomCategory.trim() || 'Unit',
          ratio: Number(editUomRatio) || 1,
          uomType: editUomType,
        }),
      });
      setEditingUom(null);
      await loadAll();
      setNoticeMsg(`Đã cập nhật đơn vị tính "${trimmed}".`);
    } catch (err) {
      setEditUomError(
        err instanceof ApiError
          ? err.message
          : 'Không cập nhật được đơn vị tính.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUom = async () => {
    if (!editingUom) return;
    if (!window.confirm(`Xóa đơn vị tính "${editingUom.name}"?`)) return;
    setSaving(true);
    setEditUomError(null);
    try {
      await apiFetch(`/products/uoms/${editingUom.id}`, { method: 'DELETE' });
      const deletedName = editingUom.name;
      setEditingUom(null);
      await loadAll();
      setNoticeMsg(`Đã xóa đơn vị tính "${deletedName}".`);
    } catch (err) {
      setEditUomError(
        err instanceof ApiError ? err.message : 'Không thể xóa đơn vị tính.',
      );
    } finally {
      setSaving(false);
    }
  };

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

  const categoryTreeRows = useMemo(() => {
    const childrenByParent = new Map<string, ProductCategoryDto[]>();
    for (const c of categories) {
      if (c.parentId && catMap.has(c.parentId)) {
        const list = childrenByParent.get(c.parentId) ?? [];
        list.push(c);
        childrenByParent.set(c.parentId, list);
      }
    }
    const q = search.trim().toLowerCase();
    const out: Array<{
      cat: ProductCategoryDto;
      depth: number;
      childCount: number;
    }> = [];
    const visit = (cat: ProductCategoryDto, depth: number) => {
      const children = childrenByParent.get(cat.id) ?? [];
      out.push({ cat, depth, childCount: children.length });
      if (expandedCatIds.includes(cat.id)) {
        for (const child of children) visit(child, depth + 1);
      }
    };
    if (q) {
      return filteredCategories.map((cat) => ({
        cat,
        depth: 0,
        childCount: (childrenByParent.get(cat.id) ?? []).length,
      }));
    }
    const roots = categories.filter((c) => !c.parentId || !catMap.has(c.parentId));
    for (const r of roots) visit(r, 0);
    return out;
  }, [categories, catMap, expandedCatIds, filteredCategories, search]);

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
          enabledViews={[]}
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
                onClick={() => changeTab('categories')}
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
                onClick={() => changeTab('uoms')}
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
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-[#f8f6f9] text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Tên danh mục</th>
                      <th className="px-4 py-3">Danh mục cha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categoryTreeRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={2}
                          className="px-4 py-8 text-center text-xs text-slate-400"
                        >
                          Chưa có danh mục nào.
                        </td>
                      </tr>
                    ) : (
                      categoryTreeRows.map(({ cat, depth, childCount }) => {
                        const isExpanded = expandedCatIds.includes(cat.id);
                        return (
                          <tr
                            key={cat.id}
                            onClick={() => openEditCategory(cat)}
                            className="cursor-pointer transition hover:bg-slate-50"
                          >
                            <td className="px-4 py-2.5">
                              <div
                                className="flex items-center gap-1.5"
                                style={{ paddingLeft: `${depth * 24}px` }}
                              >
                                {childCount > 0 && !search.trim() ? (
                                  <button
                                    type="button"
                                    aria-label={
                                      isExpanded ? 'Thu gọn' : 'Mở rộng'
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleExpandCat(cat.id);
                                    }}
                                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronRight className="h-4 w-4" />
                                    )}
                                  </button>
                                ) : (
                                  <span className="inline-block w-5 shrink-0" />
                                )}
                                <span className="font-semibold text-[#714b67]">
                                  {cat.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-600">
                              {cat.parentId
                                ? catMap.get(cat.parentId) || '—'
                                : 'Cấp gốc'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <DataListView
                data={filteredUoms}
                columns={uomColumns}
                onRowClick={openEditUom}
              />
            )}
          </div>
        )}
      </div>

      {/* Modal: Chỉnh sửa / Xóa danh mục */}
      {editingCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => void handleUpdateCategory(e)}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Chỉnh sửa danh mục
              </h3>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên danh mục *
              </label>
              <input
                type="text"
                autoFocus
                required
                value={editCatName}
                onChange={(e) => setEditCatName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Danh mục cha (tùy chọn)
              </label>
              <select
                value={editParentId}
                onChange={(e) => setEditParentId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">-- Cấp gốc --</option>
                {categories
                  .filter((c) => c.id !== editingCat.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            {editCatError && (
              <p className="text-xs font-medium text-rose-600">
                {editCatError}
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteCategory()}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa danh mục
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCat(null)}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Chỉnh sửa / Xóa đơn vị tính */}
      {editingUom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => void handleUpdateUom(e)}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Chỉnh sửa đơn vị tính
              </h3>
              <button
                type="button"
                onClick={() => setEditingUom(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên đơn vị tính *
              </label>
              <input
                type="text"
                autoFocus
                required
                value={editUomName}
                onChange={(e) => setEditUomName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Nhóm đơn vị
              </label>
              <input
                type="text"
                value={editUomCategory}
                onChange={(e) => setEditUomCategory(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Loại đơn vị
                </label>
                <select
                  value={editUomType}
                  onChange={(e) =>
                    setEditUomType(e.target.value as UomDto['uomType'])
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="reference">Đơn vị gốc</option>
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
                  value={editUomRatio}
                  onChange={(e) => setEditUomRatio(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            {editUomError && (
              <p className="text-xs font-medium text-rose-600">
                {editUomError}
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteUom()}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa đơn vị tính
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUom(null)}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </ProtectedShell>
  );
}

export default function ProductCategoriesAndUomsPage() {
  return (
    <Suspense fallback={null}>
      <ProductCategoriesAndUomsPageContent />
    </Suspense>
  );
}
