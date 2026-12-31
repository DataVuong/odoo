'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CreateProductCategorySchema,
  CreateProductTemplateSchema,
  CreateUomSchema,
  type ProductCategoryDto,
  type ProductTemplateDto,
  type ProductType,
  type TaxDto,
  type UomDto,
} from '@erp/shared';
import { Package, Plus } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';
import { ProductDataMenu } from './data-menu';

const TYPE_LABELS: Record<ProductType, string> = {
  storable: 'Hàng lưu kho',
  consumable: 'Tiêu dùng',
  service: 'Dịch vụ',
};

const formatVnd = (amount: number) =>
  `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)} ₫`;

function ProductsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlProductId = searchParams.get('id');
  const urlIsNew = searchParams.get('new') === '1';
  const urlView = searchParams.get('view') === 'kanban' ? 'kanban' : 'list';
  const urlFiltersParam = searchParams.get('filters');

  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [uoms, setUoms] = useState<UomDto[]>([]);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [saleTaxes, setSaleTaxes] = useState<TaxDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>(() =>
    urlFiltersParam ? urlFiltersParam.split(',').filter(Boolean) : [],
  );
  const [viewMode, setViewMode] = useState<ErpViewMode>(urlView);
  const [selected, setSelected] = useState<ProductTemplateDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const syncUrl = useCallback(
    (
      next: {
        id?: string | null;
        isNew?: boolean;
        view?: ErpViewMode;
        filters?: string[];
      },
      mode: 'push' | 'replace' = 'push',
    ) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.id !== undefined) {
        if (next.id) {
          params.set('id', next.id);
          params.delete('new');
        } else {
          params.delete('id');
        }
      }
      if (next.isNew !== undefined) {
        if (next.isNew) {
          params.set('new', '1');
          params.delete('id');
        } else {
          params.delete('new');
        }
      }
      if (next.view !== undefined) {
        if (next.view === 'list') params.delete('view');
        else params.set('view', next.view);
      }
      if (next.filters !== undefined) {
        if (next.filters.length === 0) params.delete('filters');
        else params.set('filters', next.filters.join(','));
      }
      const qs = params.toString();
      const target = qs ? `/products?${qs}` : '/products';
      if (mode === 'replace') router.replace(target, { scroll: false });
      else router.push(target, { scroll: false });
    },
    [router, searchParams],
  );
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Quick-add UoM and Category states
  const [showAddUom, setShowAddUom] = useState(false);
  const [newUomName, setNewUomName] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [form, setForm] = useState({
    name: '',
    productType: 'storable' as ProductType,
    uomId: '',
    categoryId: '',
    sku: '',
    barcode: '',
    listPrice: '',
    standardCost: '',
    description: '',
    defaultTaxIds: [] as string[],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodList, uomList, catList, taxList] = await Promise.all([
        apiFetch<ProductTemplateDto[]>('/products'),
        apiFetch<UomDto[]>('/products/uoms'),
        apiFetch<ProductCategoryDto[]>('/products/categories'),
        apiFetch<TaxDto[]>('/settings/taxes'),
      ]);
      setProducts(prodList);
      setUoms(uomList);
      setCategories(catList);
      setSaleTaxes(taxList.filter((tax) => tax.type === 'sale' && !tax.isArchived));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không tải được sản phẩm.',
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
    return products.filter((p) => {
      if (activeFilters.length > 0 && !activeFilters.includes(p.productType)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, search, activeFilters]);

  const priceSummary = useMemo(() => {
    const salePrice = Number(form.listPrice) || 0;
    const cost = Number(form.standardCost) || 0;
    const selectedTaxRate = saleTaxes
      .filter((tax) => form.defaultTaxIds.includes(tax.id))
      .reduce((total, tax) => total + tax.rate, 0);

    return {
      afterTax: salePrice * (1 + selectedTaxRate / 100),
      grossProfit: salePrice - cost,
      belowCost: form.listPrice !== '' && form.standardCost !== '' && salePrice < cost,
      selectedTaxRate,
    };
  }, [form.listPrice, form.standardCost, form.defaultTaxIds, saleTaxes]);

  const openNew = useCallback(
    (updateUrl = true) => {
      setSelected(null);
      setCreating(true);
      setFieldErrors({});
      setError(null);
      setForm({
        name: '',
        productType: 'storable',
        uomId: uoms[0]?.id ?? '',
        categoryId: categories[0]?.id ?? '',
        sku: '',
        barcode: '',
        listPrice: '',
        standardCost: '',
        description: '',
        defaultTaxIds: [],
      });
      if (updateUrl) syncUrl({ isNew: true, id: null });
    },
    [uoms, categories, syncUrl],
  );

  const openEdit = useCallback(
    (p: ProductTemplateDto, updateUrl = true) => {
      setCreating(false);
      setSelected(p);
      setFieldErrors({});
      setError(null);
      setForm({
        name: p.name,
        productType: p.productType,
        uomId: p.uomId,
        categoryId: p.categoryId ?? '',
        sku: p.sku ?? '',
        barcode: p.barcode ?? '',
        listPrice: String(p.listPrice),
        standardCost: String(p.standardCost),
        description: p.description ?? '',
        defaultTaxIds: p.defaultTaxIds,
      });
      if (updateUrl) syncUrl({ id: p.id, isNew: false });
    },
    [syncUrl],
  );

  useEffect(() => {
    setViewMode(urlView);
  }, [urlView]);

  useEffect(() => {
    setActiveFilters(
      urlFiltersParam ? urlFiltersParam.split(',').filter(Boolean) : [],
    );
  }, [urlFiltersParam]);

  useEffect(() => {
    if (loading) return;
    if (urlProductId) {
      const found = products.find((p) => p.id === urlProductId);
      if (found && selected?.id !== found.id) {
        openEdit(found, false);
      }
    } else if (urlIsNew) {
      if (!creating) openNew(false);
    } else if (selected || creating) {
      setSelected(null);
      setCreating(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, urlProductId, urlIsNew, products]);

  const handleCreateUom = async () => {
    setError(null);
    const parsed = CreateUomSchema.safeParse({ name: newUomName });
    if (!parsed.success) {
      const msg = parsed.error.flatten().fieldErrors.name?.[0];
      setFieldErrors((prev) => ({
        ...prev,
        newUom: msg || 'Tên đơn vị tính không hợp lệ',
      }));
      return;
    }
    try {
      const created = await apiFetch<UomDto>('/products/uoms', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setUoms((prev) =>
        prev.some((u) => u.id === created.id) ? prev : [...prev, created],
      );
      setForm((prev) => ({ ...prev, uomId: created.id }));
      setNewUomName('');
      setShowAddUom(false);
      setFieldErrors((prev) => ({ ...prev, uomId: '', newUom: '' }));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thêm được đơn vị tính.',
      );
    }
  };

  const handleCreateCategory = async () => {
    setError(null);
    const parsed = CreateProductCategorySchema.safeParse({ name: newCatName });
    if (!parsed.success) {
      const msg = parsed.error.flatten().fieldErrors.name?.[0];
      setFieldErrors((prev) => ({
        ...prev,
        newCat: msg || 'Tên danh mục không hợp lệ',
      }));
      return;
    }
    try {
      const created = await apiFetch<ProductCategoryDto>(
        '/products/categories',
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        },
      );
      setCategories((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created],
      );
      setForm((prev) => ({ ...prev, categoryId: created.id }));
      setNewCatName('');
      setShowAddCat(false);
      setFieldErrors((prev) => ({ ...prev, categoryId: '', newCat: '' }));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thêm được danh mục.',
      );
    }
  };

  const handleSave = async () => {
    setError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!form.uomId) {
      nextErrors.uomId = 'Vui lòng chọn hoặc thêm Đơn vị tính trước khi lưu';
    }
    if (!form.categoryId) {
      nextErrors.categoryId = 'Vui lòng chọn hoặc thêm Danh mục trước khi lưu';
    }

    const payload = {
      name: form.name.trim(),
      productType: form.productType,
      uomId: form.uomId,
      categoryId: form.categoryId || null,
      sku: form.sku.trim() || null,
      barcode: form.barcode.trim() || null,
      description: form.description.trim() || null,
      defaultTaxIds: form.defaultTaxIds,
      listPrice: form.listPrice === '' ? 0 : Number(form.listPrice),
      standardCost: form.standardCost === '' ? 0 : Number(form.standardCost),
    };

    const parsed = CreateProductTemplateSchema.safeParse(payload);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      for (const [k, msgs] of Object.entries(flat)) {
        if (msgs && msgs.length > 0 && !nextErrors[k]) {
          nextErrors[k] = msgs[0];
        }
      }
    }

    if (Object.keys(nextErrors).length > 0 || !parsed.success) {
      setFieldErrors(nextErrors);
      setError('Vui lòng kiểm tra lại các trường thông tin sản phẩm.');
      return;
    }

    setSaving(true);
    try {
      if (selected) {
        const updated = await apiFetch<ProductTemplateDto>(
          `/products/${selected.id}`,
          { method: 'PATCH', body: JSON.stringify(parsed.data) },
        );
        setSelected(updated);
      } else {
        const created = await apiFetch<ProductTemplateDto>('/products', {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        });
        setCreating(false);
        setSelected(created);
        syncUrl({ id: created.id, isNew: false }, 'replace');
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lưu thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await apiFetch(`/products/${selected.id}`, { method: 'DELETE' });
      setSelected(null);
      syncUrl({ id: null, isNew: false }, 'replace');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lưu trữ thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<ProductTemplateDto, unknown>[] = [
    {
      accessorKey: 'name',
      header: 'Tên sản phẩm',
      cell: ({ row }) => (
        <div className="flex items-center gap-2 font-medium text-slate-900">
          <Package className="h-4 w-4 text-[#714b67]" />
          {row.original.name}
        </div>
      ),
    },
    { accessorKey: 'sku', header: 'SKU' },
    {
      accessorKey: 'productType',
      header: 'Loại',
      cell: ({ row }) => TYPE_LABELS[row.original.productType],
    },
    {
      accessorKey: 'listPrice',
      header: 'Giá bán',
      cell: ({ row }) => row.original.listPrice.toLocaleString('vi-VN') + ' ₫',
    },
    {
      accessorKey: 'standardCost',
      header: 'Giá vốn',
      cell: ({ row }) => row.original.standardCost.toLocaleString('vi-VN') + ' ₫',
    },
  ];

  const isFormOpen = creating || selected !== null;

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbActions={
          !isFormOpen ? (
            <ProductDataMenu
              products={filtered}
              categories={categories}
              uoms={uoms}
              reload={loadAll}
            />
          ) : undefined
        }
        breadcrumbs={[
          {
            label: 'Sản phẩm',
            onClick: () => {
              setSelected(null);
              setCreating(false);
              syncUrl({ id: null, isNew: false });
            },
          },
          ...(isFormOpen
            ? [{ label: selected ? selected.name : 'Tạo mới' }]
            : []),
        ]}
        newLabel="Mới"
        onNew={() => openNew()}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'storable', label: 'Hàng lưu kho' },
          { id: 'consumable', label: 'Tiêu dùng' },
          { id: 'service', label: 'Dịch vụ' },
        ]}
        activeFilters={activeFilters}
        onToggleFilter={(id) => {
          const next = activeFilters.includes(id)
            ? activeFilters.filter((x) => x !== id)
            : [...activeFilters, id];
          setActiveFilters(next);
          syncUrl({ filters: next }, 'replace');
        }}
        viewMode={viewMode}
        onViewModeChange={(mode) => {
          setViewMode(mode);
          syncUrl({ view: mode }, 'replace');
        }}
        enabledViews={isFormOpen ? [] : ['list', 'kanban']}
      />

      {error && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {error}
        </div>
      )}

      {isFormOpen ? (
        <FormViewShell
          title={selected ? form.name : 'Sản phẩm mới'}
          subtitle={TYPE_LABELS[form.productType]}
          actions={[
            {
              label: saving ? 'Đang lưu...' : 'Lưu',
              variant: 'primary',
              disabled: saving,
              onClick: () => void handleSave(),
            },
            ...(selected
              ? [
                  {
                    label: 'Lưu trữ',
                    variant: 'danger' as const,
                    disabled: saving,
                    onClick: () => void handleArchive(),
                  },
                ]
              : []),
            {
              label: 'Quay lại',
              variant: 'secondary',
              onClick: () => {
                setSelected(null);
                setCreating(false);
                syncUrl({ id: null, isNew: false });
              },
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tên sản phẩm *
                </label>
                <input
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, name: '' }));
                  }}
                  className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                    fieldErrors.name ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.name}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Loại sản phẩm
                </label>
                <select
                  value={form.productType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      productType: e.target.value as ProductType,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="storable">Hàng lưu kho (Storable)</option>
                  <option value="consumable">Tiêu dùng (Consumable)</option>
                  <option value="service">Dịch vụ (Service)</option>
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600">
                    Đơn vị tính *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddUom((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#714b67] hover:underline"
                  >
                    <Plus className="h-3 w-3" /> Thêm ĐVT
                  </button>
                </div>
                <select
                  value={form.uomId}
                  onChange={(e) => {
                    setForm({ ...form, uomId: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, uomId: '' }));
                  }}
                  className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                    fieldErrors.uomId ? 'border-rose-400' : 'border-slate-300'
                  }`}
                >
                  <option value="">-- Chọn đơn vị tính --</option>
                  {uoms.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.uomId && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.uomId}
                  </p>
                )}
                {showAddUom && (
                  <div className="mt-2 flex gap-2">
                    <input
                      placeholder="Tên ĐVT mới (vd: Cái, Hộp, Kg — không nhập số)"
                      value={newUomName}
                      onChange={(e) => {
                        const clean = e.target.value.replace(
                          /[^\p{L}\s&\-/]/gu,
                          '',
                        );
                        setNewUomName(clean);
                        setFieldErrors((prev) => ({ ...prev, newUom: '' }));
                      }}
                      className="flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCreateUom()}
                      className="rounded-md bg-[#714b67] px-3 py-1 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                    >
                      Thêm
                    </button>
                  </div>
                )}
                {fieldErrors.newUom && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.newUom}
                  </p>
                )}
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giá bán
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    placeholder="0"
                    value={form.listPrice}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === '' || Number(value) >= 0) {
                        setForm((current) => ({ ...current, listPrice: value }));
                      }
                    }}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giá vốn
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    placeholder="0"
                    value={form.standardCost}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === '' || Number(value) >= 0) {
                        setForm((current) => ({ ...current, standardCost: value }));
                      }
                    }}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    SKU
                  </label>
                  <input
                    value={form.sku}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^A-Za-z0-9_-]/g, '');
                      setForm({ ...form, sku: clean });
                      setFieldErrors((prev) => ({ ...prev, sku: '' }));
                    }}
                    placeholder="VD: HW-LAP-01"
                    className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                      fieldErrors.sku ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.sku && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.sku}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Mã vạch
                  </label>
                  <input
                    value={form.barcode}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^A-Za-z0-9]/g, '');
                      setForm({ ...form, barcode: clean });
                      setFieldErrors((prev) => ({ ...prev, barcode: '' }));
                    }}
                    placeholder="VD: 8934567890123"
                    className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                      fieldErrors.barcode
                        ? 'border-rose-400'
                        : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.barcode && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.barcode}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600">
                    Danh mục *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddCat((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#714b67] hover:underline"
                  >
                    <Plus className="h-3 w-3" /> Thêm danh mục
                  </button>
                </div>
                <select
                  value={form.categoryId}
                  onChange={(e) => {
                    setForm({ ...form, categoryId: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, categoryId: '' }));
                  }}
                  className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                    fieldErrors.categoryId
                      ? 'border-rose-400'
                      : 'border-slate-300'
                  }`}
                >
                  <option value="">-- Chọn danh mục --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.categoryId && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.categoryId}
                  </p>
                )}
                {showAddCat && (
                  <div className="mt-2 flex gap-2">
                    <input
                      placeholder="Tên danh mục mới (không nhập số)"
                      value={newCatName}
                      onChange={(e) => {
                        const clean = e.target.value.replace(
                          /[^\p{L}\s&\-/]/gu,
                          '',
                        );
                        setNewCatName(clean);
                        setFieldErrors((prev) => ({ ...prev, newCat: '' }));
                      }}
                      className="flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCreateCategory()}
                      className="rounded-md bg-[#714b67] px-3 py-1 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                    >
                      Thêm
                    </button>
                  </div>
                )}
                {fieldErrors.newCat && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.newCat}
                  </p>
                )}
              </div>
              <fieldset className="rounded-md border border-slate-200 p-3">
                <legend className="px-1 text-xs font-medium text-slate-600">
                  Thuế bán ra mặc định
                </legend>
                {saleTaxes.length ? (
                  <div className="space-y-1.5">
                    {saleTaxes.map((tax) => (
                      <label key={tax.id} className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={form.defaultTaxIds.includes(tax.id)}
                          onChange={(e) =>
                            setForm((current) => ({
                              ...current,
                              defaultTaxIds: e.target.checked
                                ? [...current.defaultTaxIds, tax.id]
                                : current.defaultTaxIds.filter((id) => id !== tax.id),
                            }))
                          }
                        />
                        {tax.name} ({tax.rate}%)
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Chưa có thuế bán ra đang bật.</p>
                )}
              </fieldset>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <p className="mb-2 text-xs font-semibold text-slate-700">Ước tính nhanh</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">Giá sau thuế</span>
                    <p className="mt-0.5 font-semibold text-slate-900">{formatVnd(priceSummary.afterTax)}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Lãi gộp (giá bán − giá vốn)</span>
                    <p className={`mt-0.5 font-semibold ${priceSummary.grossProfit < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatVnd(priceSummary.grossProfit)}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  Giá sau thuế đang tính theo giá bán cộng {priceSummary.selectedTaxRate}% thuế bán ra đã chọn.
                </p>
              </div>
              {priceSummary.belowCost && (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Giá bán thấp hơn giá vốn. Bạn vẫn có thể lưu sản phẩm nếu đây là chủ đích.
                </p>
              )}
            </div>
          }
          chatter={
            selected
              ? { resModel: 'product.template', resId: selected.id }
              : undefined
          }
        />
      ) : loading ? (
        <div className="p-6 text-sm text-slate-500">Đang tải sản phẩm...</div>
      ) : (
        <div className="p-4 sm:p-6">
          <DataListView
            data={filtered}
            columns={columns}
            enableCsvExport
            csvFileName="products.csv"
            onRowClick={(p) => openEdit(p)}
          />
        </div>
      )}
    </ProtectedShell>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={null}>
      <ProductsPageContent />
    </Suspense>
  );
}
