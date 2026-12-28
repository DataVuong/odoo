'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { SaleOrderDto } from '@erp/shared';
import { CheckCircle2, FileDown, PenTool } from 'lucide-react';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

function formatVnd(v: number): string {
  return `${Math.round(v).toLocaleString('vi-VN')} ₫`;
}

export default function SaleOrderPortalPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [order, setOrder] = useState<SaleOrderDto | null>(null);
  const [signedBy, setSignedBy] = useState('');
  const [signatureText, setSignatureText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/sales/portal/${token}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Không tìm thấy báo giá.');
      setOrder((await res.json()) as SaleOrderDto);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải báo giá.');
    }
  }, [token]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !signedBy.trim() || !signatureText.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/sales/portal/${token}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signedBy: signedBy.trim(),
          signatureData: signatureText.trim(),
        }),
      });
      if (!res.ok) throw new Error('Không thể ký xác nhận báo giá.');
      setOrder((await res.json()) as SaleOrderDto);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f6f3f8] p-6">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {error && (
          <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {!order ? (
          <p className="text-sm text-slate-500">Đang tải báo giá...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#714b67]">
                  Customer Portal · Báo giá trực tuyến
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">
                  {order.code}
                </h1>
                <p className="text-xs text-slate-500">
                  Khách hàng: <strong>{order.partnerName || order.partnerId}</strong> ·
                  Ngày lập: {new Date(order.orderDate).toLocaleDateString('vi-VN')}
                </p>
              </div>
              <a
                href={`${API_BASE}/sales/portal/${token}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileDown className="h-4 w-4" /> Tải PDF
              </a>
            </div>

            <table className="mt-4 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Sản phẩm / Dịch vụ</th>
                  <th className="py-2 text-right">SL</th>
                  <th className="py-2 text-right">Đơn giá</th>
                  <th className="py-2 text-right">VAT%</th>
                  <th className="py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((l) => (
                  <tr key={l.id} className="border-b border-slate-100">
                    <td className="py-2 font-medium text-slate-800">
                      {l.description}
                    </td>
                    <td className="py-2 text-right">{l.quantity}</td>
                    <td className="py-2 text-right">{formatVnd(l.unitPrice)}</td>
                    <td className="py-2 text-right">{l.taxRate}%</td>
                    <td className="py-2 text-right font-semibold">
                      {formatVnd(l.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto mt-4 max-w-xs space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Trước thuế:</span>
                <span>{formatVnd(order.amountUntaxed)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Thuế VAT:</span>
                <span>{formatVnd(order.amountTax)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold text-[#714b67]">
                <span>Tổng cộng:</span>
                <span>{formatVnd(order.amountTotal)}</span>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-5">
              {order.signedBy ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Đã ký xác nhận bởi <strong>{order.signedBy}</strong> lúc{' '}
                  {order.signedAt
                    ? new Date(order.signedAt).toLocaleString('vi-VN')
                    : ''}
                  .
                </div>
              ) : (
                <form onSubmit={(e) => void handleSign(e)} className="space-y-3">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <PenTool className="h-4 w-4 text-[#714b67]" /> Ký xác nhận
                    đặt hàng trực tuyến
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      placeholder="Họ tên người ký *"
                      value={signedBy}
                      onChange={(e) => setSignedBy(e.target.value)}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="Chữ ký xác nhận (nhập tên viết tay) *"
                      value={signatureText}
                      onChange={(e) => setSignatureText(e.target.value)}
                      className="rounded-md border border-slate-300 px-3 py-2 font-serif italic text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-md bg-[#714b67] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                  >
                    {submitting ? 'Đang xác nhận...' : 'Chấp nhận & Ký báo giá'}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
