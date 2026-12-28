'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  ProductCategoryDto,
  ProductTemplateDto,
  ProductType,
  UomDto,
} from '@erp/shared';
import { Package } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';

const TYPE_LABELS: Record<ProductType, string> = {
  storable: 'Hàng lưu kho',
  consumable: 'Tiêu dùng',
  service: 'Dịch vụ',
};

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [uoms, setUoms] = useState<UomDto[]>([]);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selected, setSelected] = useState<ProductTemplateDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    productType: 'storable' as ProductType,
    uomId: '',
    categoryId: '',
    sku: '',
    barcode: '',
    listPrice: 0,
    standardCost: 0,
    description: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodList, uomList, catList] = await Promise.all([
        apiFetch<ProductTemplateDto[]>('/products'),
        apiFetch<UomDto[]>('/products/uoms'),
        apiFetch<ProductCategoryDto[]>('/products/categories'),
      ]);
      setProducts(prodList);
      setUoms(uomList);
      setCategories(catList);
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

  const openNew = () => {
    setSelected(null);
    setCreating(true);
    setForm({
      name: '',
      productType: 'storable',
      uomId: uoms[0]?.id ?? '',
      categoryId: categories[0]?.id ?? '',
      sku: '',
      barcode: '',
      listPrice: 0,
      standardCost: 0,
      description: '',
    });
  };

  const openEdit = (p: ProductTemplateDto) => {
    setCreating(false);
    setSelected(p);
    setForm({
      name: p.name,
      productType: p.productType,
      uomId: p.uomId,
      categoryId: p.categoryId ?? '',
      sku: p.sku ?? '',
      barcode: p.barcode ?? '',
      listPrice: p.listPrice,
      standardCost: p.standardCost,
      description: p.description ?? '',
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        categoryId: form.categoryId || null,
        sku: form.sku || null,
        barcode: form.barcode || null,
        description: form.description || null,
        listPrice: Number(form.listPrice),
        standardCost: Number(form.standardCost),
      };
      if (selected) {
        const updated = await apiFetch<ProductTemplateDto>(
          `/products/${selected.id}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
        );
        setSelected(updated);
      } else {
        const created = await apiFetch<ProductTemplateDto>('/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setCreating(false);
        setSelected(created);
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
        breadcrumbs={[
          {
            label: 'Sản phẩm',
            onClick: () => {
              setSelected(null);
              setCreating(false);
            },
          },
          ...(isFormOpen
            ? [{ label: selected ? selected.name : 'Tạo mới' }]
            : []),
        ]}
        newLabel="Mới"
        onNew={openNew}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'storable', label: 'Hàng lưu kho' },
          { id: 'consumable', label: 'Tiêu dùng' },
          { id: 'service', label: 'Dịch vụ' },
        ]}
        activeFilters={activeFilters}
        onToggleFilter={(id) =>
          setActiveFilters((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          )
        }
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        enabledViews={['list', 'kanban']}
      />

      {error && (
        <div className="mx-4 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700 sm:mx-6">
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
              disabled: saving || !form.name.trim() || !form.uomId,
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
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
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
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Đơn vị tính *
                </label>
                <select
                  value={form.uomId}
                  onChange={(e) => setForm({ ...form, uomId: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  {uoms.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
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
                    value={form.listPrice}
                    onChange={(e) =>
                      setForm({ ...form, listPrice: Number(e.target.value) })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giá vốn
                  </label>
                  <input
                    type="number"
                    value={form.standardCost}
                    onChange={(e) =>
                      setForm({ ...form, standardCost: Number(e.target.value) })
                    }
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
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Mã vạch
                  </label>
                  <input
                    value={form.barcode}
                    onChange={(e) =>
                      setForm({ ...form, barcode: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Danh mục
                </label>
                <select
                  value={form.categoryId}
                  onChange={(e) =>
                    setForm({ ...form, categoryId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="">-- Không chọn --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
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
            onRowClick={openEdit}
          />
        </div>
      )}
    </ProtectedShell>
  );
}
