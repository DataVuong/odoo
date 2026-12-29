'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DocumentFileDto, DocumentFolderDto } from '@erp/shared';
import { COMPANY_HEADER_DISPLAY } from '@erp/shared';
import {
  Eye,
  FileText,
  Folder,
  FolderPlus,
  History,
  Receipt,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError, getStoredTokens } from '@/lib/api-client';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsPage() {
  const router = useRouter();
  const [folders, setFolders] = useState<DocumentFolderDto[]>([]);
  const [files, setFiles] = useState<DocumentFileDto[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string>('ALL');
  const [newFolderName, setNewFolderName] = useState('');
  const [selectedFile, setSelectedFile] = useState<DocumentFileDto | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const folderQs =
        activeFolderId !== 'ALL' ? `?folderId=${activeFolderId}` : '';
      const [fList, docList] = await Promise.all([
        apiFetch<DocumentFolderDto[]>('/documents/folders'),
        apiFetch<DocumentFileDto[]>(`/documents/files${folderQs}`),
      ]);
      setFolders(fList);
      setFiles(docList);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được kho tài liệu.',
      );
    }
  }, [activeFolderId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    setErrorMsg(null);
    try {
      await apiFetch('/documents/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      setNewFolderName('');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không tạo được thư mục.');
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    versionTargetId?: string,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Không đọc được file'));
        reader.readAsDataURL(file);
      });

      if (versionTargetId) {
        await apiFetch(`/documents/files/${versionTargetId}/versions`, {
          method: 'POST',
          body: JSON.stringify({
            contentBase64: dataUrl,
            mimeType: file.type || 'application/octet-stream',
          }),
        });
        setNoticeMsg(`Đã cập nhật phiên bản mới cho ${file.name}.`);
      } else {
        await apiFetch('/documents/files', {
          method: 'POST',
          body: JSON.stringify({
            folderId: activeFolderId !== 'ALL' ? activeFolderId : null,
            name: file.name,
            mimeType: file.type || 'application/pdf',
            contentBase64: dataUrl,
            tags: ['upload'],
          }),
        });
        setNoticeMsg(`Đã tải lên tài liệu "${file.name}".`);
      }
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Tải file lên thất bại.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const openPreview = async (doc: DocumentFileDto) => {
    setErrorMsg(null);
    setSelectedFile(doc);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    try {
      const { accessToken, activeCompanyId } = getStoredTokens();
      const headers = new Headers();
      if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
      if (activeCompanyId) headers.set(COMPANY_HEADER_DISPLAY, activeCompanyId);
      const res = await fetch(`${API_BASE}/documents/files/${doc.id}/content`, {
        headers,
      });
      if (!res.ok) throw new Error('Không thể tải nội dung xem trước');
      const blob = await res.blob();
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi xem trước file.');
    }
  };

  const handleShare = async (doc: DocumentFileDto) => {
    setErrorMsg(null);
    try {
      const updated = await apiFetch<DocumentFileDto>(
        `/documents/files/${doc.id}/share`,
        {
          method: 'POST',
          body: JSON.stringify({ expiresInHours: 72 }),
        },
      );
      const url = `${window.location.origin}/documents/share/${updated.shareToken}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setNoticeMsg(`Đã tạo link chia sẻ (hiệu lực 72 giờ): ${url}`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Tạo link chia sẻ lỗi.');
    }
  };

  const handleCreateVendorBill = async (doc: DocumentFileDto) => {
    setBusy(true);
    try {
      const bill = await apiFetch<{ id: string }>(
        `/documents/files/${doc.id}/create-vendor-bill`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      router.push(`/invoicing?id=${bill.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tạo được hóa đơn mua.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateExpense = async (doc: DocumentFileDto) => {
    setBusy(true);
    try {
      await apiFetch(`/documents/files/${doc.id}/create-expense`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      router.push('/expenses');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tạo được phiếu chi phí.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="text-sm font-bold text-slate-900">
          Kho Tài liệu Tập trung ({files.length} tệp)
        </h1>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]">
          <Upload className="h-3.5 w-3.5" />
          {busy ? 'Đang tải lên...' : 'Tải lên PDF / Ảnh'}
          <input
            type="file"
            accept=".pdf,image/*"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </label>
      </div>

      {errorMsg && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {errorMsg}
        </div>
      )}
      {noticeMsg && (
        <div className="w-full border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 sm:px-6">
          {noticeMsg}
        </div>
      )}

      <div className="flex min-h-[calc(100vh-110px)] flex-col md:flex-row">
        {/* Left Folder Sidebar */}
        <aside className="w-full shrink-0 border-r border-slate-200 bg-white p-4 md:w-64">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Workspace / Thư mục
          </div>
          <div className="space-y-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveFolderId('ALL')}
              className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 ${
                activeFolderId === 'ALL'
                  ? 'bg-[#714b67]/10 font-semibold text-[#714b67]'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Folder className="h-4 w-4" /> Tất cả tài liệu
              </span>
            </button>
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFolderId(f.id)}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 ${
                  activeFolderId === f.id
                    ? 'bg-[#714b67]/10 font-semibold text-[#714b67]'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Folder className="h-4 w-4 shrink-0" />
                  <span className="truncate">{f.name}</span>
                </span>
                <span className="text-[11px] text-slate-400">{f.fileCount}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex gap-1.5 border-t border-slate-100 pt-4">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Thư mục mới..."
              className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleCreateFolder()}
              className="rounded bg-slate-800 p-1.5 text-white hover:bg-slate-700"
              title="Tạo thư mục"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* File Cards Grid */}
        <section className="flex-1 p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {files.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#714b67]/10 text-[#714b67]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900">
                          {doc.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          v{doc.version} · {formatBytes(doc.sizeBytes)} ·{' '}
                          {doc.folderName || 'Gốc'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {doc.sha256 && (
                    <div className="mt-2 truncate font-mono text-[10px] text-slate-400">
                      SHA-256: {doc.sha256.slice(0, 24)}...
                    </div>
                  )}

                  {doc.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {doc.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => void openPreview(doc)}
                    className="inline-flex items-center gap-1 rounded bg-[#714b67] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#5e3d56]"
                  >
                    <Eye className="h-3 w-3" /> Xem trước
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare(doc)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                  >
                    <Share2 className="h-3 w-3" /> Chia sẻ
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50">
                    <History className="h-3 w-3" /> Up v{doc.version + 1}
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => void handleFileUpload(e, doc.id)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateVendorBill(doc)}
                    className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                  >
                    <FileText className="h-3 w-3" /> Tạo HĐ mua
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateExpense(doc)}
                    className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-800 hover:bg-sky-100"
                  >
                    <Receipt className="h-3 w-3" /> Tạo Chi phí
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Inline PDF / Image Preview Modal */}
      {selectedFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSelectedFile(null)}
        >
          <div
            className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedFile.name} (v{selectedFile.version})
                </h3>
                {selectedFile.shareToken && (
                  <div className="text-[11px] text-emerald-700">
                    Link chia sẻ: /documents/share/{selectedFile.shareToken}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2">
              {!previewUrl ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Đang tải bản xem trước...
                </div>
              ) : selectedFile.mimeType.startsWith('image/') ? (
                <img
                  src={previewUrl}
                  alt={selectedFile.name}
                  className="mx-auto max-h-full object-contain"
                />
              ) : (
                <iframe
                  src={previewUrl}
                  title={selectedFile.name}
                  className="h-full w-full rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </ProtectedShell>
  );
}
