'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import type { SignFieldPlacement, SignRequestDto } from '@erp/shared';
import { CheckCircle2, Download, Eraser, PenTool, ShieldCheck } from 'lucide-react';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

interface PublicSignData {
  request: SignRequestDto;
  fields: SignFieldPlacement[];
  sourceFileName: string;
}

export default function PublicSignPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [data, setData] = useState<PublicSignData | null>(null);
  const [signerName, setSignerName] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // HTML5 Signature Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_BASE}/sign/public/${token}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Không tìm thấy yêu cầu ký.');
        return res.json() as Promise<PublicSignData>;
      })
      .then((res) => {
        setData(res);
        setSignerName(res.request.signerName);
        const init: Record<string, string> = {};
        for (const f of res.fields) {
          if (f.type === 'name') init[f.id] = res.request.signerName;
          if (f.type === 'date') init[f.id] = new Date().toLocaleDateString('vi-VN');
        }
        setFieldValues(init);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Lỗi tải trang ký.'));
  }, [token]);

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
    setHasDrawn(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleCompleteSign = async () => {
    if (!data || !token) return;
    setError(null);
    setSubmitting(true);
    try {
      const nextValues = { ...fieldValues };
      const sigPng =
        hasDrawn && canvasRef.current
          ? canvasRef.current.toDataURL('image/png')
          : signerName;
      for (const f of data.fields) {
        if (f.type === 'signature') {
          nextValues[f.id] = sigPng;
        }
      }

      const res = await fetch(`${API_BASE}/sign/public/${token}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim() || data.request.signerName,
          fieldValues: nextValues,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.message || 'Không thể hoàn tất ký.');
      }
      const updatedReq = (await res.json()) as SignRequestDto;
      setData({ ...data, request: updatedReq });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ký tài liệu thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const pdfUrl = `${API_BASE}/sign/public/${token}/${data?.request.state === 'signed' ? 'signed-pdf' : 'pdf'}`;

  return (
    <div className="min-h-screen bg-[#f3eff6] p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#714b67] px-5 py-3.5 text-white shadow-sm">
          <div className="flex items-center gap-2">
            <PenTool className="h-5 w-5" />
            <div>
              <h1 className="text-sm font-bold">
                {data ? `${data.request.code} — ${data.request.title}` : 'Cổng Ký tên Điện tử'}
              </h1>
              <div className="text-[11px] text-white/80">
                Xác thực mật mã SHA-256 & ghép chữ ký trực tiếp vào PDF
              </div>
            </div>
          </div>
          {data?.request.state === 'signed' && (
            <a
              href={`${API_BASE}/sign/public/${token}/signed-pdf`}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-[#714b67]"
            >
              <Download className="h-3.5 w-3.5" /> Tải bản PDF đã ký
            </a>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {data && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="h-[75vh] overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
              <iframe src={pdfUrl} title="PDF Preview" className="h-full w-full" />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
              {data.request.state === 'signed' ? (
                <div className="space-y-4 text-center py-6">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Tài liệu đã được ký điện tử thành công!
                  </h2>
                  <p className="text-xs text-slate-600">
                    Người ký: <strong>{data.request.signerName}</strong> · Thời điểm:{' '}
                    {data.request.signedAt
                      ? new Date(data.request.signedAt).toLocaleString('vi-VN')
                      : '—'}
                  </p>
                  {data.request.signedSha256 && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-left font-mono text-[11px] text-emerald-800 break-all">
                      <div className="mb-1 flex items-center gap-1 font-sans font-bold">
                        <ShieldCheck className="h-4 w-4" /> Mã kiểm chứng SHA-256:
                      </div>
                      {data.request.signedSha256}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <h2 className="text-sm font-bold text-slate-900">
                    Điền thông tin & Vẽ chữ ký
                  </h2>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Họ tên người ký *
                    </label>
                    <input
                      type="text"
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  {data.fields
                    .filter((f) => f.type !== 'signature')
                    .map((f) => (
                      <div key={f.id}>
                        <label className="mb-1 block font-semibold text-slate-700">
                          {f.label}
                        </label>
                        {f.type === 'checkbox' ? (
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={fieldValues[f.id] === 'true'}
                              onChange={(e) =>
                                setFieldValues((prev) => ({
                                  ...prev,
                                  [f.id]: e.target.checked ? 'true' : 'false',
                                }))
                              }
                            />
                            Xác nhận đồng ý
                          </label>
                        ) : (
                          <input
                            type="text"
                            value={fieldValues[f.id] || ''}
                            onChange={(e) =>
                              setFieldValues((prev) => ({
                                ...prev,
                                [f.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                          />
                        )}
                      </div>
                    ))}

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-semibold text-slate-700">
                        Vẽ chữ ký tay vào khung bên dưới
                      </label>
                      <button
                        type="button"
                        onClick={clearCanvas}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600"
                      >
                        <Eraser className="h-3 w-3" /> Xóa vẽ lại
                      </button>
                    </div>
                    <canvas
                      ref={canvasRef}
                      width={360}
                      height={130}
                      onPointerDown={startDraw}
                      onPointerMove={moveDraw}
                      onPointerUp={endDraw}
                      onPointerLeave={endDraw}
                      className="w-full touch-none rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 cursor-crosshair"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleCompleteSign()}
                    className="w-full rounded-md bg-[#714b67] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                  >
                    {submitting
                      ? 'Đang ghép chữ ký PDF & sinh SHA-256...'
                      : 'Xác nhận Ký điện tử'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
