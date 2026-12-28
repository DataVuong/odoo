'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CreateCurrencySchema,
  CreateTaxSchema,
  SUPPORTED_CURRENCIES,
  SUPPORTED_CURRENCY_CODES,
  UpdateCompanySchema,
  type CompanyDto,
  type CurrencyDto,
  type PartnerDto,
  type RoleDto,
  type SequenceDto,
  type SupportedCurrencyCode,
  type TaxDto,
} from '@erp/shared';
import { RotateCcw } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function SettingsPage() {
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [taxes, setTaxes] = useState<TaxDto[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [sequences, setSequences] = useState<SequenceDto[]>([]);
  const [archivedContacts, setArchivedContacts] = useState<PartnerDto[]>([]);
  const [tab, setTab] = useState<'company' | 'taxes' | 'sequences' | 'archive'>(
    'company',
  );
  const [companyName, setCompanyName] = useState('');
  const [companyCurrency, setCompanyCurrency] =
    useState<SupportedCurrencyCode>('VND');
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // New Tax form
  const [taxForm, setTaxForm] = useState({
    name: '',
    rate: '',
    type: 'sale' as 'sale' | 'purchase',
  });

  // Currency form (restricted to VND & USD)
  const [currForm, setCurrForm] = useState<{
    code: SupportedCurrencyCode;
    rateToBase: string;
  }>({
    code: 'USD',
    rateToBase: String(SUPPORTED_CURRENCIES.USD.defaultRate),
  });

  const loadSettings = useCallback(async () => {
    try {
      const [comp, taxList, currList, roleList, seqList, archList] =
        await Promise.all([
          apiFetch<CompanyDto>('/settings/company'),
          apiFetch<TaxDto[]>('/settings/taxes'),
          apiFetch<CurrencyDto[]>('/settings/currencies'),
          apiFetch<RoleDto[]>('/settings/roles'),
          apiFetch<SequenceDto[]>('/settings/sequences'),
          apiFetch<PartnerDto[]>('/contacts?archived=true').catch(() => []),
        ]);
      setCompany(comp);
      setCompanyName(comp.name);
      setCompanyCurrency(
        comp.currency === 'USD' ? 'USD' : 'VND',
      );
      setTaxes(taxList);
      setCurrencies(
        currList.filter((c) => c.code === 'VND' || c.code === 'USD'),
      );
      setRoles(roleList);
      setSequences(seqList);
      setArchivedContacts(archList);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Không tải được thiết lập.',
      });
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveCompany = async () => {
    setCompanyError(null);
    setMessage(null);
    const parsed = UpdateCompanySchema.safeParse({
      name: companyName.trim(),
      currency: companyCurrency,
    });
    if (!parsed.success) {
      setCompanyError(
        parsed.error.flatten().fieldErrors.name?.[0] ||
          'Tên công ty không hợp lệ',
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await apiFetch<CompanyDto>('/settings/company', {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      setCompany(updated);
      setMessage({ type: 'success', text: 'Đã cập nhật thông tin công ty.' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Lưu thất bại.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTax = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const parsed = CreateTaxSchema.safeParse({
      name: taxForm.name.trim(),
      rate: Number(taxForm.rate),
      type: taxForm.type,
    });
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors)
        .flat()
        .find(Boolean);
      setMessage({
        type: 'error',
        text: firstErr || 'Thông tin thuế không hợp lệ.',
      });
      return;
    }
    try {
      await apiFetch<TaxDto>('/settings/taxes', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setTaxForm({ name: '', rate: '', type: 'sale' });
      setMessage({ type: 'success', text: 'Đã thêm thuế VAT mới.' });
      await loadSettings();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Thêm thuế thất bại.',
      });
    }
  };

  const handleCreateCurrency = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const meta = SUPPORTED_CURRENCIES[currForm.code];
    const parsed = CreateCurrencySchema.safeParse({
      code: meta.code,
      name: meta.name,
      symbol: meta.symbol,
      rateToBase: Number(currForm.rateToBase),
    });
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors)
        .flat()
        .find(Boolean);
      setMessage({
        type: 'error',
        text: firstErr || 'Thông tin tiền tệ không hợp lệ.',
      });
      return;
    }
    try {
      await apiFetch<CurrencyDto>('/settings/currencies', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setMessage({
        type: 'success',
        text: `Đã cập nhật tỷ giá ${meta.code} (${meta.symbol}).`,
      });
      await loadSettings();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Lưu tiền tệ thất bại.',
      });
    }
  };

  const handleRestoreContact = async (id: string) => {
    setMessage(null);
    try {
      await apiFetch(`/contacts/${id}/restore`, { method: 'POST' });
      setMessage({ type: 'success', text: 'Đã khôi phục đối tác.' });
      await loadSettings();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Khôi phục thất bại.',
      });
    }
  };

  return (
    <ProtectedShell>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <h1 className="text-lg font-bold text-slate-900">
          Thiết lập Hệ thống (Settings)
        </h1>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-200">
          {[
            { id: 'company', label: 'Công ty' },
            { id: 'taxes', label: 'Thuế VAT & Tiền tệ' },
            { id: 'sequences', label: 'Phân quyền & Sequence' },
            {
              id: 'archive',
              label: `Lưu trữ danh bạ (${archivedContacts.length})`,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as typeof tab);
                setMessage(null);
              }}
              className={`border-b-2 px-4 py-2 text-xs font-semibold ${
                tab === t.id
                  ? 'border-[#714b67] text-[#714b67]'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {message && (
          <div
            className={`mt-4 rounded-md border px-3 py-2 text-xs ${
              message.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {message.text}
          </div>
        )}

        {tab === 'company' && company && (
          <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên công ty
              </label>
              <input
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  setCompanyError(null);
                }}
                className={`w-full max-w-md rounded-md border px-3 py-1.5 text-sm ${
                  companyError ? 'border-rose-400' : 'border-slate-300'
                }`}
              />
              {companyError && (
                <p className="mt-1 text-xs text-rose-600">{companyError}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tiền tệ mặc định
              </label>
              <select
                value={companyCurrency}
                onChange={(e) =>
                  setCompanyCurrency(e.target.value as SupportedCurrencyCode)
                }
                className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {SUPPORTED_CURRENCY_CODES.map((code) => {
                  const meta = SUPPORTED_CURRENCIES[code];
                  return (
                    <option key={code} value={code}>
                      {meta.code} — {meta.name} ({meta.symbol})
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="text-xs text-slate-500">
              Mã công ty: <strong>{company.code}</strong>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveCompany()}
              className="rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
            >
              {saving ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </div>
        )}

        {tab === 'taxes' && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Thuế suất VAT
              </h2>
              <form
                onSubmit={(e) => void handleCreateTax(e)}
                className="mb-4 grid grid-cols-3 gap-2"
              >
                <input
                  placeholder="Tên (vd: VAT 10%)"
                  value={taxForm.name}
                  onChange={(e) =>
                    setTaxForm({ ...taxForm, name: e.target.value })
                  }
                  className="col-span-3 rounded border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-1"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Thuế suất %"
                  value={taxForm.rate}
                  onChange={(e) =>
                    setTaxForm({
                      ...taxForm,
                      rate: e.target.value.replace(/[^0-9.]/g, ''),
                    })
                  }
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-1">
                  <select
                    value={taxForm.type}
                    onChange={(e) =>
                      setTaxForm({
                        ...taxForm,
                        type: e.target.value as 'sale' | 'purchase',
                      })
                    }
                    className="flex-1 rounded border border-slate-300 px-1.5 py-1.5 text-xs"
                  >
                    <option value="sale">Bán</option>
                    <option value="purchase">Mua</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded bg-[#714b67] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                  >
                    Thêm
                  </button>
                </div>
              </form>
              <ul className="space-y-2 text-xs">
                {taxes.map((t) => (
                  <li
                    key={t.id}
                    className="flex justify-between rounded border border-slate-100 px-3 py-2"
                  >
                    <span>{t.name}</span>
                    <span className="font-semibold text-[#714b67]">
                      {t.rate}% ({t.type})
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Tiền tệ & Tỷ giá (VND / USD)
              </h2>
              <form
                onSubmit={(e) => void handleCreateCurrency(e)}
                className="mb-4 flex flex-wrap gap-2"
              >
                <select
                  value={currForm.code}
                  onChange={(e) => {
                    const nextCode = e.target.value as SupportedCurrencyCode;
                    const existing = currencies.find((c) => c.code === nextCode);
                    setCurrForm({
                      code: nextCode,
                      rateToBase: String(
                        existing?.rateToBase ??
                          SUPPORTED_CURRENCIES[nextCode].defaultRate,
                      ),
                    });
                  }}
                  className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {SUPPORTED_CURRENCY_CODES.map((code) => {
                    const meta = SUPPORTED_CURRENCIES[code];
                    return (
                      <option key={code} value={code}>
                        {meta.code} — {meta.name} ({meta.symbol})
                      </option>
                    );
                  })}
                </select>
                <div className="flex gap-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Tỷ giá VND"
                    value={currForm.rateToBase}
                    onChange={(e) =>
                      setCurrForm({
                        ...currForm,
                        rateToBase: e.target.value.replace(/[^0-9.]/g, ''),
                      })
                    }
                    className="w-28 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                  >
                    Lưu
                  </button>
                </div>
              </form>
              <ul className="space-y-2 text-xs">
                {currencies.map((c) => (
                  <li
                    key={c.id}
                    className="flex justify-between rounded border border-slate-100 px-3 py-2"
                  >
                    <span>
                      {c.code} — {c.name} ({c.symbol})
                    </span>
                    <span className="font-semibold">
                      {c.rateToBase.toLocaleString('vi-VN')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'sequences' && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Vai trò RBAC
              </h2>
              <ul className="space-y-2 text-xs">
                {roles.map((r) => (
                  <li
                    key={r.id}
                    className="rounded border border-slate-100 px-3 py-2"
                  >
                    <div className="font-semibold">{r.name}</div>
                    <div className="mt-1 text-slate-500">
                      Quyền: {r.permissions.join(', ')}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Bộ đếm chứng từ (ir_sequences)
              </h2>
              <ul className="space-y-2 text-xs">
                {sequences.map((s) => (
                  <li
                    key={s.id}
                    className="flex justify-between rounded border border-slate-100 px-3 py-2"
                  >
                    <div>
                      <div className="font-semibold">{s.name}</div>
                      <div className="text-slate-500">{s.prefix}</div>
                    </div>
                    <span className="font-mono text-[#714b67]">
                      Next: {s.nextNumber}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'archive' && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Danh bạ đã lưu trữ (Archived Contacts)
            </h2>
            {archivedContacts.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Chưa có đối tác nào bị lưu trữ.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {archivedContacts.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded border border-slate-100 px-3 py-2.5"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {p.name}
                      </div>
                      <div className="text-slate-500">
                        {[p.email, p.phone, p.city].filter(Boolean).join(' · ') ||
                          'Không có thông tin liên hệ'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRestoreContact(p.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#714b67]/30 px-2.5 py-1 text-xs font-semibold text-[#714b67] hover:bg-[#714b67]/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Khôi phục
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
