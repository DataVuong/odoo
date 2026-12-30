'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { CreatePartnerSchema, type PartnerDto } from '@erp/shared';
import { Archive, Building2, Mail, Phone, RotateCcw, User } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  type ErpViewMode,
} from '@/components/views';
import { ContactDataMenu } from './data-menu';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function ContactsPage() {
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [selected, setSelected] = useState<PartnerDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    name: '',
    isCompany: true,
    isCustomer: true,
    isVendor: false,
    isEmployee: false,
    taxCode: '',
    email: '',
    phone: '',
    street: '',
    city: '',
  });

  const [showArchived, setShowArchived] = useState(false);

  const loadPartners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PartnerDto[]>(
        `/contacts${showArchived ? '?archived=true' : ''}`,
      );
      setPartners(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không tải được danh bạ.',
      );
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    void loadPartners();
  }, [loadPartners]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      if (activeFilters.includes('customer') && !p.isCustomer) return false;
      if (activeFilters.includes('vendor') && !p.isVendor) return false;
      if (activeFilters.includes('employee') && !p.isEmployee) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q) ||
        (p.taxCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [partners, search, activeFilters]);

  const openNew = () => {
    setSelected(null);
    setCreating(true);
    setFieldErrors({});
    setError(null);
    setForm({
      name: '',
      isCompany: true,
      isCustomer: true,
      isVendor: false,
      isEmployee: false,
      taxCode: '',
      email: '',
      phone: '',
      street: '',
      city: '',
    });
  };

  const openEdit = (p: PartnerDto) => {
    setCreating(false);
    setSelected(p);
    setFieldErrors({});
    setError(null);
    setForm({
      name: p.name,
      isCompany: p.isCompany,
      isCustomer: p.isCustomer,
      isVendor: p.isVendor,
      isEmployee: p.isEmployee,
      taxCode: p.taxCode ?? '',
      email: p.email ?? '',
      phone: p.phone ?? '',
      street: p.street ?? '',
      city: p.city ?? '',
    });
  };

  const handleSave = async () => {
    setError(null);
    setFieldErrors({});
    const payload = {
      ...form,
      name: form.name.trim(),
      taxCode: form.taxCode.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      street: form.street.trim() || null,
      city: form.city.trim() || null,
    };

    const parsed = CreatePartnerSchema.safeParse(payload);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const nextErrors: Record<string, string> = {};
      for (const [k, msgs] of Object.entries(flat)) {
        if (msgs && msgs.length > 0) nextErrors[k] = msgs[0];
      }
      setFieldErrors(nextErrors);
      setError('Vui lòng kiểm tra lại các trường thông tin không hợp lệ.');
      return;
    }

    setSaving(true);
    try {
      if (selected) {
        const updated = await apiFetch<PartnerDto>(`/contacts/${selected.id}`, {
          method: 'PATCH',
          body: JSON.stringify(parsed.data),
        });
        setSelected(updated);
      } else {
        const created = await apiFetch<PartnerDto>('/contacts', {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        });
        setCreating(false);
        setSelected(created);
      }
      await loadPartners();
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
      await apiFetch(`/contacts/${selected.id}`, { method: 'DELETE' });
      setSelected(null);
      await loadPartners();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lưu trữ thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (id: string) => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/contacts/${id}/restore`, { method: 'POST' });
      setSelected(null);
      await loadPartners();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Khôi phục thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<PartnerDto, unknown>[] = [
    {
      accessorKey: 'name',
      header: 'Tên đối tác',
      cell: ({ row }) => (
        <div className="flex items-center gap-2 font-medium text-slate-900">
          {row.original.isCompany ? (
            <Building2 className="h-4 w-4 text-[#714b67]" />
          ) : (
            <User className="h-4 w-4 text-slate-500" />
          )}
          {row.original.name}
        </div>
      ),
    },
    { accessorKey: 'email', header: 'Email' },
    { accessorKey: 'phone', header: 'Điện thoại' },
    { accessorKey: 'city', header: 'Thành phố' },
    {
      id: 'roles',
      header: 'Phân loại',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.isCustomer && (
            <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              Khách hàng
            </span>
          )}
          {row.original.isVendor && (
            <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
              Nhà cung cấp
            </span>
          )}
          {row.original.isEmployee && (
            <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
              Nhân viên
            </span>
          )}
        </div>
      ),
    },
  ];

  const isFormOpen = creating || selected !== null;

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbActions={!isFormOpen && <ContactDataMenu contacts={filtered} reload={loadPartners} />}
        breadcrumbs={[
          {
            label: 'Danh bạ',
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
          { id: 'customer', label: 'Khách hàng' },
          { id: 'vendor', label: 'Nhà cung cấp' },
          { id: 'employee', label: 'Nhân viên' },
          { id: 'archived', label: 'Đã lưu trữ' },
        ]}
        activeFilters={[
          ...activeFilters,
          ...(showArchived ? ['archived'] : []),
        ]}
        onToggleFilter={(id) => {
          if (id === 'archived') {
            setShowArchived((prev) => !prev);
            return;
          }
          setActiveFilters((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          );
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        enabledViews={isFormOpen ? [] : ['list', 'kanban']}
        extraActions={
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setCreating(false);
              setShowArchived((prev) => !prev);
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition ${
              showArchived
                ? 'border-[#714b67] bg-[#714b67] text-white hover:bg-[#5e3d56]'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showArchived ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                Đang xem: Lưu trữ
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" />
                Lưu trữ
              </>
            )}
          </button>
        }
      />

      {error && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {error}
        </div>
      )}

      {isFormOpen ? (
        <FormViewShell
          title={selected ? form.name : 'Đối tác mới'}
          subtitle={form.isCompany ? 'Công ty' : 'Cá nhân'}
          actions={[
            {
              label: saving ? 'Đang lưu...' : 'Lưu',
              variant: 'primary',
              disabled: saving || !form.name.trim(),
              onClick: () => void handleSave(),
            },
            ...(selected
              ? [
                  selected.isArchived
                    ? {
                        label: 'Khôi phục',
                        variant: 'primary' as const,
                        disabled: saving,
                        onClick: () => void handleRestore(selected.id),
                      }
                    : {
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
                  Tên đối tác *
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
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isCompany}
                    onChange={(e) =>
                      setForm({ ...form, isCompany: e.target.checked })
                    }
                  />
                  Công ty
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isCustomer}
                    onChange={(e) =>
                      setForm({ ...form, isCustomer: e.target.checked })
                    }
                  />
                  Khách hàng
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isVendor}
                    onChange={(e) =>
                      setForm({ ...form, isVendor: e.target.checked })
                    }
                  />
                  Nhà cung cấp
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isEmployee}
                    onChange={(e) =>
                      setForm({ ...form, isEmployee: e.target.checked })
                    }
                  />
                  Nhân viên
                </label>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Mã số thuế
                </label>
                <input
                  inputMode="numeric"
                  value={form.taxCode}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/[^0-9-]/g, '');
                    setForm({ ...form, taxCode: digitsOnly });
                    setFieldErrors((prev) => ({ ...prev, taxCode: '' }));
                  }}
                  placeholder="Ví dụ: 0312345678"
                  className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                    fieldErrors.taxCode ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.taxCode && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.taxCode}
                  </p>
                )}
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, email: '' }));
                  }}
                  placeholder="name@company.com"
                  className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                    fieldErrors.email ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Điện thoại
                </label>
                <input
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => {
                    const phoneOnly = e.target.value.replace(/[^0-9+]/g, '');
                    setForm({ ...form, phone: phoneOnly });
                    setFieldErrors((prev) => ({ ...prev, phone: '' }));
                  }}
                  placeholder="Ví dụ: 0901234567"
                  className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                    fieldErrors.phone ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Địa chỉ / Thành phố
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      placeholder="Số nhà, đường"
                      value={form.street}
                      onChange={(e) => {
                        setForm({ ...form, street: e.target.value });
                        setFieldErrors((prev) => ({ ...prev, street: '' }));
                      }}
                      className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                        fieldErrors.street
                          ? 'border-rose-400'
                          : 'border-slate-300'
                      }`}
                    />
                    {fieldErrors.street && (
                      <p className="mt-1 text-xs text-rose-600">
                        {fieldErrors.street}
                      </p>
                    )}
                  </div>
                  <div>
                    <input
                      placeholder="Thành phố"
                      value={form.city}
                      onChange={(e) => {
                        setForm({ ...form, city: e.target.value });
                        setFieldErrors((prev) => ({ ...prev, city: '' }));
                      }}
                      className={`w-full rounded-md border px-3 py-1.5 text-sm ${
                        fieldErrors.city
                          ? 'border-rose-400'
                          : 'border-slate-300'
                      }`}
                    />
                    {fieldErrors.city && (
                      <p className="mt-1 text-xs text-rose-600">
                        {fieldErrors.city}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          }
          chatter={
            selected
              ? { resModel: 'res.partner', resId: selected.id }
              : undefined
          }
        />
      ) : loading ? (
        <div className="p-6 text-sm text-slate-500">Đang tải danh bạ...</div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-6">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openEdit(p)}
              className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-[#714b67]"
            >
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                {p.isCompany ? (
                  <Building2 className="h-4 w-4 text-[#714b67]" />
                ) : (
                  <User className="h-4 w-4 text-slate-500" />
                )}
                <span className="truncate">{p.name}</span>
              </div>
              {p.email && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                  <Mail className="h-3.5 w-3.5" />
                  {p.email}
                </p>
              )}
              {p.phone && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <Phone className="h-3.5 w-3.5" />
                  {p.phone}
                </p>
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="p-4 sm:p-6">
          <DataListView
            data={filtered}
            columns={columns}
            enableCsvExport
            csvFileName="contacts.csv"
            onRowClick={openEdit}
          />
        </div>
      )}
    </ProtectedShell>
  );
}


