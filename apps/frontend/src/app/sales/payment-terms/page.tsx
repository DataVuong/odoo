'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { PaymentTermDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch } from '@/lib/api-client';

export default function PaymentTermsPage() {
  const [terms, setTerms] = useState<PaymentTermDto[]>([]);
  const [name, setName] = useState('');
  const [days, setDays] = useState('15');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const data = await apiFetch<PaymentTermDto[]>('/sales/payment-terms');
    setTerms(data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await apiFetch('/sales/payment-terms', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        days: Number(days || 0),
        note: note.trim() || null,
      }),
    });
    setName('');
    setNote('');
    await load();
  };

  return (
    <ProtectedShell>
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        <h1 className="text-lg font-bold text-slate-900">
          Điều khoản thanh toán (Payment Terms)
        </h1>
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="mt-4 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4"
        >
          <input
            placeholder="Tên (vd: Net 45)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={0}
            placeholder="Số ngày"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="w-24 rounded border border-slate-300 px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="rounded bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white"
          >
            Thêm
          </button>
        </form>
        <ul className="mt-4 space-y-2">
          {terms.map((t) => (
            <li
              key={t.id}
              className="flex justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm"
            >
              <span className="font-medium text-slate-900">{t.name}</span>
              <span className="text-xs font-semibold text-[#714b67]">
                {t.days} ngày
              </span>
            </li>
          ))}
        </ul>
      </div>
    </ProtectedShell>
  );
}
