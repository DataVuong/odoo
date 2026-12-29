'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { DocumentFileDto } from '@erp/shared';
import { Download, FileText } from 'lucide-react';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export default function SharedDocumentPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [meta, setMeta] = useState<DocumentFileDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_BASE}/documents/share/${token}`)
      .then(async (res) => {
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.message || 'Link chia sẻ không hợp lệ hoặc đã hết hạn.');
        }
        return res.json() as Promise<DocumentFileDto>;
      })
      .then(setMeta)
      .catch((err) => setError(err instanceof Error ? err.message : 'Lỗi tải file'));
  }, [token]);

  const contentUrl = `${API_BASE}/documents/share/${token}/content`;

  return (
    <div className="min-h-screen bg-[#f3eff6] p-4 sm:p-8">
      <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#714b67] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            <span className="text-sm font-bold">
              {meta ? `${meta.name} (v${meta.version})` : 'Tài liệu được chia sẻ'}
            </span>
          </div>
          {meta && (
            <a
              href={contentUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
            >
              <Download className="h-3.5 w-3.5" /> Tải xuống
            </a>
          )}
        </div>

        {error ? (
          <div className="p-8 text-center text-sm text-rose-600">{error}</div>
        ) : !meta ? (
          <div className="p-8 text-center text-sm text-slate-500">Đang tải...</div>
        ) : (
          <div className="p-4 space-y-3">
            {meta.sha256 && (
              <div className="rounded bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600">
                SHA-256: {meta.sha256}
              </div>
            )}
            <div className="h-[72vh] overflow-hidden rounded-lg border border-slate-200">
              {meta.mimeType.startsWith('image/') ? (
                <img
                  src={contentUrl}
                  alt={meta.name}
                  className="mx-auto max-h-full object-contain"
                />
              ) : (
                <iframe
                  src={contentUrl}
                  title={meta.name}
                  className="h-full w-full"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
