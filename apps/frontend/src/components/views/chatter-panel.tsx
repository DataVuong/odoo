'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CreateMailActivitySchema,
  CreateMailMessageSchema,
  type MailActivityDto,
  type MailActivityType,
  type MailMessageDto,
} from '@erp/shared';
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Paperclip,
  Send,
  StickyNote,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';

const API_ORIGIN = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/api\/v1\/?$/, '');

function resolveAttachmentUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

export interface ChatterPanelProps {
  resModel: string;
  resId: string;
}

export function ChatterPanel({ resModel, resId }: ChatterPanelProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<MailMessageDto[]>([]);
  const [activities, setActivities] = useState<MailActivityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'comment' | 'internal_note' | 'activity'>(
    'comment',
  );
  const [body, setBody] = useState('');
  const [actType, setActType] = useState<MailActivityType>('todo');
  const [actSummary, setActSummary] = useState('');
  const [actDueDate, setActDueDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [msgs, acts] = await Promise.all([
        apiFetch<MailMessageDto[]>(`/chatter/${resModel}/${resId}/messages`),
        apiFetch<MailActivityDto[]>(
          `/chatter/${resModel}/${resId}/activities`,
        ),
      ]);
      setMessages(msgs);
      setActivities(acts);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu Chatter.',
      );
    } finally {
      setLoading(false);
    }
  }, [resModel, resId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = CreateMailMessageSchema.safeParse({
      resModel,
      resId,
      messageType: mode === 'internal_note' ? 'internal_note' : 'comment',
      body: body.trim(),
    });
    if (!parsed.success) {
      setError('Vui lòng nhập nội dung tin nhắn.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<MailMessageDto>('/chatter/messages', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setMessages((prev) => [created, ...prev]);
      setBody('');
      setSelectedFiles([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gửi tin nhắn thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    const parsed = CreateMailActivitySchema.safeParse({
      resModel,
      resId,
      activityType: actType,
      summary: actSummary.trim(),
      dueDate: new Date(`${actDueDate}T09:00:00.000Z`).toISOString(),
      assigneeId: user.id,
    });
    if (!parsed.success) {
      setError('Vui lòng nhập tóm tắt hoạt động và ngày hạn hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<MailActivityDto>('/chatter/activities', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setActivities((prev) => [created, ...prev]);
      setActSummary('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tạo hoạt động thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const markDone = async (id: string) => {
    try {
      const updated = await apiFetch<MailActivityDto>(
        `/chatter/activities/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ state: 'done' }),
        },
      );
      setActivities((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cập nhật thất bại.');
    }
  };

  return (
    <aside className="flex h-full flex-col border-l border-slate-200 bg-white">
      {/* Mode Switcher */}
      <div className="flex border-b border-slate-200 p-2 gap-1">
        <button
          type="button"
          onClick={() => setMode('comment')}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
            mode === 'comment'
              ? 'bg-[#714b67] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Gửi tin
        </button>
        <button
          type="button"
          onClick={() => setMode('internal_note')}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
            mode === 'internal_note'
              ? 'bg-amber-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <StickyNote className="h-3.5 w-3.5" />
          Ghi chú nội bộ
        </button>
        <button
          type="button"
          onClick={() => setMode('activity')}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
            mode === 'activity'
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Hoạt động
        </button>
      </div>

      {/* Composer */}
      <div className="border-b border-slate-200 p-3">
        {mode === 'activity' ? (
          <form onSubmit={handleCreateActivity} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={actType}
                onChange={(e) => setActType(e.target.value as MailActivityType)}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#714b67]"
              >
                <option value="todo">Việc cần làm</option>
                <option value="call">Cuộc gọi</option>
                <option value="email">Email</option>
                <option value="meeting">Cuộc họp</option>
              </select>
              <input
                type="date"
                value={actDueDate}
                onChange={(e) => setActDueDate(e.target.value)}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#714b67]"
              />
            </div>
            <input
              type="text"
              value={actSummary}
              onChange={(e) => setActSummary(e.target.value)}
              placeholder="Tóm tắt hoạt động..."
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#714b67]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Lên lịch
            </button>
          </form>
        ) : (
          <form onSubmit={handleSendMessage} className="space-y-2">
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                mode === 'internal_note'
                  ? 'Ghi chú nội bộ...'
                  : 'Gửi tin nhắn...'
              }
              className={`w-full rounded-md border p-2 text-xs outline-none ${
                mode === 'internal_note'
                  ? 'border-amber-300 bg-amber-50/40 focus:border-amber-500'
                  : 'border-slate-300 focus:border-[#714b67]'
              }`}
            />
            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedFiles.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                  >
                    <Paperclip className="h-3 w-3 text-slate-400" />
                    <span className="max-w-[140px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFiles((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100">
                <Paperclip className="h-3.5 w-3.5" />
                Đính kèm ({selectedFiles.length})
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) =>
                    setSelectedFiles(Array.from(e.target.files || []))
                  }
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {mode === 'internal_note' ? 'Lưu ghi chú' : 'Gửi'}
              </button>
            </div>
          </form>
        )}

        {error && (
          <p className="mt-2 rounded bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
            {error}
          </p>
        )}
      </div>

      {/* Feed */}
      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-[#714b67]" />
          </div>
        ) : (
          <>
            {activities.length > 0 && (
              <section className="space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  Hoạt động đã lên lịch
                </h4>
                {activities.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      a.state === 'done'
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-sky-200 bg-sky-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-800">
                          {a.summary}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {a.activityType.toUpperCase()} · Hạn{' '}
                          {new Date(a.dueDate).toLocaleDateString('vi-VN')} ·{' '}
                          {a.assigneeName}
                        </div>
                      </div>
                      {a.state !== 'done' ? (
                        <button
                          type="button"
                          onClick={() => void markDone(a.id)}
                          className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 shadow-sm hover:bg-emerald-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Xong
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Hoàn thành
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </section>
            )}

            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Lịch sử trao đổi & Audit Log
              </h4>
              {messages.length === 0 && (
                <p className="text-xs text-slate-400">Chưa có tin nhắn nào.</p>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    m.messageType === 'internal_note'
                      ? 'border-amber-200 bg-amber-50/60'
                      : m.messageType === 'system_tracking'
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {m.authorName}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(m.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-slate-700">{m.body}</p>
                  {m.trackingValues && m.trackingValues.length > 0 && (
                    <ul className="mt-2 space-y-0.5 rounded bg-white/80 p-1.5 text-[11px] text-slate-600">
                      {m.trackingValues.map((tv, i) => (
                        <li key={i}>
                          <span className="font-semibold">{tv.field}:</span>{' '}
                          <span className="line-through opacity-70">
                            {String(tv.oldValue ?? '—')}
                          </span>{' '}
                          →{' '}
                          <span className="font-semibold text-slate-900">
                            {String(tv.newValue ?? '—')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.attachments.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={resolveAttachmentUrl(att.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-[#714b67] hover:underline"
                        >
                          <Paperclip className="h-3 w-3" />
                          {att.fileName}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
