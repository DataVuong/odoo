'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  CompanyDto,
  CurrencyDto,
  RoleDto,
  SequenceDto,
  TaxDto,
} from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

export default function SettingsPage() {
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [taxes, setTaxes] = useState<TaxDto[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [sequences, setSequences] = useState<SequenceDto[]>([]);
  const [tab, setTab] = useState<'company' | 'taxes' | 'sequences'>('company');
  const [companyName, setCompanyName] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const [comp, taxList, currList, roleList, seqList] = await Promise.all([
        apiFetch<CompanyDto>('/settings/company'),
        apiFetch<TaxDto[]>('/settings/taxes'),
        apiFetch<CurrencyDto[]>('/settings/currencies'),
        apiFetch<RoleDto[]>('/settings/roles'),
        apiFetch<SequenceDto[]>('/settings/sequences'),
      ]);
      setCompany(comp);
      setCompanyName(comp.name);
      setTaxes(taxList);
      setCurrencies(currList);
      setRoles(roleList);
      setSequences(seqList);
    } catch (err) {
      setMessage(
        err instanceof ApiError ? err.message : 'Không tải được thiết lập.',
      );
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveCompany = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await apiFetch<CompanyDto>('/settings/company', {
        method: 'PATCH',
        body: JSON.stringify({ name: companyName }),
      });
      setCompany(updated);
      setMessage('Đã cập nhật thông tin công ty.');
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Lưu thất bại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedShell>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <h1 className="text-lg font-bold text-slate-900">
          Thiết lập Hệ thống (Settings)
        </h1>

        <div className="mt-4 flex gap-2 border-b border-slate-200">
          {[
            { id: 'company', label: 'Công ty' },
            { id: 'taxes', label: 'Thuế VAT & Tiền tệ' },
            { id: 'sequences', label: 'Phân quyền & Sequence' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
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
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {message}
          </div>
        )}

        {tab === 'company' && company && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên công ty
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full max-w-md rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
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
                Tiền tệ & Tỷ giá
              </h2>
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
      </div>
    </ProtectedShell>
  );
}
