'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CreateTaxSchema,
  UpdateCompanySchema,
  type CompanyDto,
  type CurrencyDto,
  type PartnerDto,
  type RoleDto,
  type SequenceDto,
  type TaxDto,
} from '@erp/shared';
import { RotateCcw } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function SettingsPage() {
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [taxes, setTaxes] = useState<TaxDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [sequences, setSequences] = useState<SequenceDto[]>([]);
  const [archivedContacts, setArchivedContacts] = useState<PartnerDto[]>([]);
  const [tab, setTab] = useState<'company' | 'taxes' | 'sequences' | 'archive'>(
    'company',
  );
  const [companyName, setCompanyName] = useState('');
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
  const [taxNameEdited, setTaxNameEdited] = useState(false);

  // New Currency form
  const [currForm, setCurrForm] = useState({
    code: '',
    name: '',
    symbol: '',
    rateToBase: '',
  });
  const [currencyCatalog, setCurrencyCatalog] = useState<
    Array<{ iso_code: string; name: string; symbol: string }>
  >([]);
  const [currencyQuery, setCurrencyQuery] = useState('');
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [currencyCatalogLoading, setCurrencyCatalogLoading] = useState(false);
  const [selectedCurrencyCode, setSelectedCurrencyCode] = useState<string | null>(null);
  const [currencyLookupError, setCurrencyLookupError] = useState<string | null>(null);
  const currencyPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!currencyPickerRef.current?.contains(event.target as Node)) {
        setCurrencyMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);

  const loadCurrencyCatalog = async () => {
    if (currencyCatalog.length || currencyCatalogLoading) return;
    setCurrencyCatalogLoading(true);
    setCurrencyLookupError(null);
    try {
      const response = await fetch('https://api.frankfurter.dev/v2/currencies');
      if (!response.ok) throw new Error('Không tải được danh sách tiền tệ.');
      const rows = (await response.json()) as Array<{
        iso_code: string;
        name: string;
        symbol: string;
        type: string;
      }>;
      setCurrencyCatalog(
        rows
          .filter((row) => row.type === 'currency')
          .map(({ iso_code, name, symbol }) => ({
            iso_code,
            name: iso_code === 'VND' ? 'Việt Nam đồng' : name,
            symbol,
          })),
      );
    } catch {
      setCurrencyLookupError('Không kết nối được API tiền tệ. Thử lại sau.');
    } finally {
      setCurrencyCatalogLoading(false);
    }
  };

  const selectCurrency = async (currency: {
    iso_code: string;
    name: string;
    symbol: string;
  }) => {
    setCurrencyQuery(currency.name);
    setCurrencyMenuOpen(false);
    setCurrencyLookupError(null);
    setSelectedCurrencyCode(null);
    setCurrForm({ code: currency.iso_code, name: currency.name, symbol: currency.symbol || currency.iso_code, rateToBase: '' });
    try {
      const response = await fetch(
        `https://api.frankfurter.dev/v2/rate/${currency.iso_code.toLowerCase()}/vnd`,
      );
      if (!response.ok) throw new Error('Không lấy được tỷ giá VND.');
      const result = (await response.json()) as { rate: number };
      setCurrForm((current) => ({ ...current, rateToBase: String(result.rate) }));
      setSelectedCurrencyCode(currency.iso_code);
    } catch {
      setCurrencyLookupError(`API chưa trả tỷ giá VND cho ${currency.iso_code}.`);
    }
  };

  const loadSettings = useCallback(async () => {
    try {
      const [comp, taxList, roleList, seqList, archList] =
        await Promise.all([
          apiFetch<CompanyDto>('/settings/company'),
          apiFetch<TaxDto[]>('/settings/taxes'),
          apiFetch<RoleDto[]>('/settings/roles'),
          apiFetch<SequenceDto[]>('/settings/sequences'),
          apiFetch<PartnerDto[]>('/contacts?archived=true').catch(() => []),
        ]);
      setCompany(comp);
      setCompanyName(comp.name);
      setTaxes(taxList);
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
    const parsed = UpdateCompanySchema.safeParse({ name: companyName.trim() });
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
      setTaxNameEdited(false);
      setMessage({ type: 'success', text: 'Đã thêm thuế VAT mới.' });
      await loadSettings();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Thêm thuế thất bại.',
      });
    }
  };

  const setTaxRate = (rate: string) => {
    const cleanRate = rate.replace(/[^0-9.]/g, '');
    setTaxForm((current) => ({
      ...current,
      rate: cleanRate,
      name: taxNameEdited
        ? current.name
        : cleanRate
          ? `VAT ${current.type === 'sale' ? 'Bán ra' : 'Mua vào'} ${cleanRate}%`
          : '',
    }));
  };

  const setTaxType = (type: 'sale' | 'purchase') => {
    setTaxForm((current) => ({
      ...current,
      type,
      name:
        !taxNameEdited && current.rate
          ? `VAT ${type === 'sale' ? 'Bán ra' : 'Mua vào'} ${current.rate}%`
          : current.name,
    }));
  };

  const toggleTaxArchived = async (tax: TaxDto) => {
    try {
      await apiFetch<TaxDto>(`/settings/taxes/${tax.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: !tax.isArchived }),
      });
      await loadSettings();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Không cập nhật được trạng thái thuế.',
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
            <div className="text-xs text-slate-500">
              Mã công ty: <strong>{company.code}</strong> · Tiền tệ mặc định:{' '}
              <strong>{company.currency}</strong>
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
                  placeholder="Tên thuế (có thể sửa)"
                  value={taxForm.name}
                  onChange={(e) => {
                    setTaxNameEdited(true);
                    setTaxForm((current) => ({ ...current, name: e.target.value }));
                  }}
                  className="col-span-3 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Thuế suất %"
                  value={taxForm.rate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-1">
                  <select
                    value={taxForm.type}
                    onChange={(e) =>
                      setTaxType(e.target.value as 'sale' | 'purchase')
                    }
                    className="flex-1 rounded border border-slate-300 px-1.5 py-1.5 text-xs"
                  >
                    <option value="sale">Bán ra</option>
                    <option value="purchase">Mua vào</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded bg-[#714b67] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                  >
                    Thêm
                  </button>
                </div>
              </form>
              <ul className="max-h-52 space-y-2 overflow-y-auto pr-1 text-xs">
                {taxes.map((t) => (
                  <li
                    key={t.id}
                    className={`flex justify-between rounded border px-3 py-2 ${t.isArchived ? 'border-slate-100 bg-slate-50 text-slate-400' : 'border-slate-100'}`}
                  >
                    <div>
                      <span className="font-medium">{t.name}</span>
                      <div className="mt-0.5 text-[11px]">
                        {t.type === 'sale' ? 'Bán ra' : 'Mua vào'} · {t.rate}%{t.isArchived ? ' · Đã tắt' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleTaxArchived(t)}
                      className={`self-center rounded border px-2 py-1 text-[11px] font-medium ${t.isArchived ? 'border-emerald-200 text-emerald-700' : 'border-slate-200 text-slate-600'}`}
                    >
                      {t.isArchived ? 'Bật lại' : 'Tắt'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 text-base font-semibold text-slate-900">
                Tiền tệ & Tỷ giá
              </h2>
              <div className="flex flex-1 flex-col justify-evenly gap-3">
                <div ref={currencyPickerRef} className="relative col-span-2">
                  <input
                    placeholder="Tên tiền tệ (vd: Euro)"
                    value={currencyQuery}
                    onFocus={() => {
                      setCurrencyMenuOpen(true);
                      void loadCurrencyCatalog();
                    }}
                    onChange={(e) => {
                      setCurrencyQuery(e.target.value);
                      setSelectedCurrencyCode(null);
                      setCurrForm({ code: '', name: '', symbol: '', rateToBase: '' });
                      setCurrencyMenuOpen(true);
                    }}
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                    autoComplete="off"
                    aria-label="Tìm tên tiền tệ"
                    aria-expanded={currencyMenuOpen}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setCurrencyMenuOpen(false);
                    }}
                  />
                  {currencyMenuOpen && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
                      {currencyCatalogLoading ? (
                        <p className="px-3 py-2 text-xs text-slate-500">Đang tải danh sách tiền tệ...</p>
                      ) : currencyCatalog
                          .filter((currency) => {
                            const query = currencyQuery.trim().toLowerCase();
                            return !query || currency.name.toLowerCase().includes(query) || currency.iso_code.toLowerCase().includes(query);
                          })
                          .slice(0, 30)
                          .map((currency) => (
                            <button
                              key={currency.iso_code}
                              type="button"
                              onClick={() => void selectCurrency(currency)}
                              className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-slate-50"
                            >
                              <span>{currency.name}</span>
                              <span className="text-slate-500">{currency.iso_code} · {currency.symbol}</span>
                            </button>
                          ))}
                    </div>
                  )}
                </div>
                <div>
                  <input
                    placeholder="Mã"
                    value={currForm.code}
                    readOnly={selectedCurrencyCode !== null}
                    className="w-full rounded border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-500 read-only:cursor-not-allowed"
                  />
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Tỷ giá VND"
                  value={currForm.rateToBase}
                  readOnly
                  className="rounded border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-500 read-only:cursor-not-allowed"
                />
                {currencyLookupError && (
                  <p className="text-sm text-rose-600">{currencyLookupError}</p>
                )}
              </div>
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
