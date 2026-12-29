'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type {
  SignFieldPlacement,
  SignFieldType,
  SignRequestDto,
  SignTemplateDto,
} from '@erp/shared';
import { COMPANY_HEADER_DISPLAY } from '@erp/shared';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  PenTool,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError, getStoredTokens } from '@/lib/api-client';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const FIELD_TYPES: Array<{ type: SignFieldType; label: string }> = [
  { type: 'signature', label: 'Chữ ký' },
  { type: 'name', label: 'Họ tên' },
  { type: 'date', label: 'Ngày ký' },
  { type: 'text', label: 'Văn bản' },
  { type: 'checkbox', label: 'Checkbox' },
];

export default function SignPage() {
  const [templates, setTemplates] = useState<SignTemplateDto[]>([]);
  const [requests, setRequests] = useState<SignRequestDto[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<SignTemplateDto | null>(null);
  const [editingFields, setEditingFields] = useState<SignFieldPlacement[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Create request state
  const [reqTitle, setReqTitle] = useState('');
  const [signerName, setSignerName] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [tList, rList] = await Promise.all([
        apiFetch<SignTemplateDto[]>('/sign/templates'),
        apiFetch<SignRequestDto[]>('/sign/requests'),
      ]);
      setTemplates(tList);
      setRequests(rList);
      if (tList.length > 0 && !activeTemplate) {
        setActiveTemplate(tList[0]);
        setEditingFields(tList[0].fields);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu Ký điện tử.',
      );
    }
  }, [activeTemplate]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Không đọc được PDF'));
        reader.readAsDataURL(file);
      });
      const created = await apiFetch<SignTemplateDto>('/sign/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: file.name.replace(/\.pdf$/i, ''),
          sourceFileName: file.name,
          pdfBase64: dataUrl,
          fields: [
            {
              id: `sig-${Date.now()}`,
              type: 'signature',
              label: 'Chữ ký',
              role: 'Khách hàng',
              page: 1,
              x: 0.12,
              y: 0.72,
              width: 0.32,
              height: 0.09,
              required: true,
            },
          ],
        }),
      });
      setActiveTemplate(created);
      setEditingFields(created.fields);
      setNoticeMsg(`Đã tạo mẫu PDF "${created.name}".`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Tải mẫu PDF thất bại.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const addField = (type: SignFieldType, label: string) => {
    setEditingFields((prev) => [
      ...prev,
      {
        id: `f-${Date.now()}-${prev.length}`,
        type,
        label,
        role: 'Khách hàng',
        page: 1,
        x: 0.15,
        y: Math.min(0.82, 0.25 + prev.length * 0.12),
        width: type === 'checkbox' ? 0.12 : 0.3,
        height: type === 'signature' ? 0.09 : 0.05,
        required: true,
      },
    ]);
  };

  const saveFields = async () => {
    if (!activeTemplate) return;
    setBusy(true);
    try {
      const updated = await apiFetch<SignTemplateDto>(
        `/sign/templates/${activeTemplate.id}/fields`,
        {
          method: 'PATCH',
          body: JSON.stringify({ fields: editingFields }),
        },
      );
      setActiveTemplate(updated);
      setNoticeMsg('Đã lưu tọa độ các vùng ký lên mẫu PDF.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lưu vùng ký thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendRequest = async () => {
    if (!activeTemplate || !reqTitle.trim() || !signerName.trim() || !signerEmail.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề, tên người ký và email người ký.');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const created = await apiFetch<SignRequestDto>('/sign/requests', {
        method: 'POST',
        body: JSON.stringify({
          templateId: activeTemplate.id,
          title: reqTitle.trim(),
          signerName: signerName.trim(),
          signerEmail: signerEmail.trim(),
          signerRole: 'Khách hàng',
        }),
      });
      setReqTitle('');
      setSignerName('');
      setSignerEmail('');
      setNoticeMsg(`Đã tạo yêu cầu ký ${created.code}. Mở link công khai để ký ngay!`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Tạo yêu cầu ký lỗi.');
    } finally {
      setBusy(false);
    }
  };

  const downloadSignedPdf = async (req: SignRequestDto) => {
    const { accessToken, activeCompanyId } = getStoredTokens();
    const headers = new Headers();
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    if (activeCompanyId) headers.set(COMPANY_HEADER_DISPLAY, activeCompanyId);
    const res = await fetch(`${API_BASE}/sign/requests/${req.id}/signed-pdf`, {
      headers,
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${req.code.replace(/\//g, '-')}-signed.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="text-sm font-bold text-slate-900">
          Ký tên Điện tử (Sign) — Mẫu PDF & Yêu cầu ký
        </h1>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]">
          <Upload className="h-3.5 w-3.5" />
          Upload PDF mẫu mới
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => void handleUploadTemplate(e)}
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

      <div className="grid flex-1 grid-cols-1 gap-6 overflow-auto p-4 sm:p-6 lg:grid-cols-12">
        {/* Left: Template Field Placement Editor */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Mẫu PDF:</span>
                <select
                  value={activeTemplate?.id || ''}
                  onChange={(e) => {
                    const tpl = templates.find((t) => t.id === e.target.value) || null;
                    setActiveTemplate(tpl);
                    setEditingFields(tpl?.fields || []);
                  }}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.fields.length} vùng)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={busy || !activeTemplate}
                onClick={() => void saveFields()}
                className="rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
              >
                Lưu vị trí vùng ký
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FIELD_TYPES.map((ft) => (
                <button
                  key={ft.type}
                  type="button"
                  onClick={() => addField(ft.type, ft.label)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="h-3 w-3" /> {ft.label}
                </button>
              ))}
            </div>

            {/* Interactive A4 Drag-Drop Field Canvas */}
            <div
              className="relative mx-auto aspect-[210/297] w-full max-w-[460px] select-none rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6"
              onMouseMove={(e) => {
                if (!draggingId) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = Math.max(0, Math.min(0.75, (e.clientX - rect.left) / rect.width - 0.12));
                const ny = Math.max(0, Math.min(0.9, (e.clientY - rect.top) / rect.height - 0.03));
                setEditingFields((prev) =>
                  prev.map((f) => (f.id === draggingId ? { ...f, x: nx, y: ny } : f)),
                );
              }}
              onMouseUp={() => setDraggingId(null)}
              onMouseLeave={() => setDraggingId(null)}
            >
              <div className="text-center text-xs font-semibold text-slate-400">
                {activeTemplate
                  ? `Khung trang A4: ${activeTemplate.sourceFileName} (Kéo-thả các vùng ký bên dưới)`
                  : 'Chưa có mẫu PDF'}
              </div>
              {editingFields.map((f) => (
                <div
                  key={f.id}
                  onMouseDown={() => setDraggingId(f.id)}
                  style={{
                    left: `${f.x * 100}%`,
                    top: `${f.y * 100}%`,
                    width: `${f.width * 100}%`,
                    height: `${f.height * 100}%`,
                  }}
                  className="absolute flex cursor-move items-center justify-between rounded border-2 border-[#714b67] bg-[#714b67]/15 px-2 text-[11px] font-semibold text-[#714b67] shadow-2xs"
                >
                  <span className="truncate">
                    <PenTool className="mr-1 inline h-3 w-3" />
                    {f.label}
                  </span>
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setEditingFields((prev) => prev.filter((x) => x.id !== f.id))
                    }
                    className="ml-1 text-rose-600 hover:text-rose-800"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Send Request + Requests List */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Gửi yêu cầu ký mới</h2>
            <input
              type="text"
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="Tiêu đề tài liệu cần ký *"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Tên người ký *"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={signerEmail}
                onChange={(e) => setSignerEmail(e.target.value)}
                placeholder="Email người ký *"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={busy || !activeTemplate}
              onClick={() => void handleSendRequest()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#714b67] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
            >
              <Send className="h-3.5 w-3.5" /> Tạo & Gửi Link Ký Online
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">
              Danh sách Yêu cầu ký ({requests.length})
            </div>
            <div className="divide-y divide-slate-100">
              {requests.map((r) => (
                <div key={r.id} className="p-4 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        {r.code} — {r.title}
                      </div>
                      <div className="text-slate-500">
                        Người ký: {r.signerName} ({r.signerEmail})
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.state === 'signed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.state === 'signed' && <CheckCircle2 className="h-3 w-3" />}
                      {r.state === 'signed' ? 'Đã ký' : 'Chờ ký'}
                    </span>
                  </div>

                  {r.signedSha256 && (
                    <div className="flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 font-mono text-[10px] text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">SHA-256: {r.signedSha256}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/sign/public/${r.token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded bg-[#714b67]/10 px-2.5 py-1 font-semibold text-[#714b67] hover:bg-[#714b67]/20"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {r.state === 'signed' ? 'Xem trang xác thực' : 'Mở trang ký online'}
                    </a>
                    {r.state === 'signed' && (
                      <button
                        type="button"
                        onClick={() => void downloadSignedPdf(r)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3 w-3" /> Tải PDF đã ký
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ProtectedShell>
  );
}
