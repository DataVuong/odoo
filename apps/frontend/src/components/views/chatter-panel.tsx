'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CreateMailActivitySchema,
  CreateMailMessageSchema,
  type MailActivityDto,
  type MailActivityType,
  type MailActivityTypeDto,
  type MailMessageDto,
} from '@erp/shared';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  Send,
  StickyNote,
  Trash2,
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

const FIELD_LABELS: Record<string, string> = {
  stageId: 'Giai đoạn',
  stageName: 'Giai đoạn',
  state: 'Trạng thái',
  expectedRevenue: 'Doanh thu dự kiến',
  probability: 'Xác suất',
  lostReasonId: 'Lý do không đạt',
  lostReasonName: 'Lý do không đạt',
  name: 'Tên',
  productType: 'Loại sản phẩm',
  listPrice: 'Giá bán',
  standardCost: 'Giá vốn',
  sku: 'SKU',
  email: 'Email',
  phone: 'Điện thoại',
  amountTotal: 'Tổng tiền',
  partnerId: 'Khách hàng',
  assigneeId: 'Nhân viên phụ trách',
};

const VALUE_LABELS: Record<string, string> = {
  active: 'Đang mở',
  won: 'Đạt',
  lost: 'Không đạt',
  draft: 'Nháp',
  sent: 'Đã gửi',
  sale: 'Đơn bán',
  confirmed: 'Đã xác nhận',
  done: 'Hoàn thành',
  cancel: 'Đã hủy',
  cancelled: 'Đã hủy',
  posted: 'Đã ghi sổ',
  paid: 'Đã thanh toán',
  storable: 'Hàng lưu kho',
  consumable: 'Tiêu dùng',
  service: 'Dịch vụ',
};

const HIDDEN_TRACKING_FIELDS = new Set(['stageId', 'probability', 'lostReasonId']);

function formatFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

function formatTrackedValue(
  field: string,
  value: unknown,
  stageNames?: Record<string, string>,
): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'stageId' && stageNames) {
    const mapped = stageNames[String(value)];
    if (mapped) return mapped;
  }
  if (typeof value === 'number') {
    if (field === 'probability') return `${value}%`;
    if (['expectedRevenue', 'listPrice', 'standardCost', 'amountTotal'].includes(field)) {
      return `${value.toLocaleString('vi-VN')} đ`;
    }
    return String(value);
  }
  const str = String(value);
  return VALUE_LABELS[str] ?? str;
}

function formatSystemBody(m: MailMessageDto): string {
  if (m.messageType !== 'system_tracking') return m.body;
  if (m.trackingValues && m.trackingValues.length > 0) {
    const visibleFields = m.trackingValues
      .filter((tv) => !HIDDEN_TRACKING_FIELDS.has(tv.field))
      .map((tv) => formatFieldLabel(tv.field));
    const hasStageChange = m.trackingValues.some((tv) => tv.field === 'stageId');
    if (visibleFields.length > 0) {
      return hasStageChange
        ? `Đã chuyển giai đoạn và cập nhật: ${visibleFields.join(', ')}`
        : `Đã cập nhật: ${visibleFields.join(', ')}`;
    }
    if (hasStageChange) return 'Đã chuyển giai đoạn';
  }
  const match = m.body.match(/^(?:Updated fields|Đã cập nhật):\s*(.+)$/i);
  if (match) {
    const fields = match[1]
      .split(',')
      .map((s) => s.trim())
      .filter((f) => f && !HIDDEN_TRACKING_FIELDS.has(f))
      .map(formatFieldLabel);
    if (fields.length > 0) return `Đã cập nhật: ${fields.join(', ')}`;
    return 'Đã chuyển giai đoạn';
  }
  return m.body;
}

export interface ChatterPanelProps {
  resModel: string;
  resId: string;
}

export function ChatterPanel({ resModel, resId }: ChatterPanelProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<MailMessageDto[]>([]);
  const [activities, setActivities] = useState<MailActivityDto[]>([]);
  const [activityTypes, setActivityTypes] = useState<MailActivityTypeDto[]>([]);
  const [stageNames, setStageNames] = useState<Record<string, string>>({});
  const [assignees, setAssignees] = useState<
    Array<{ id: string; fullName: string; email: string }>
  >([]);
  const [editingActivity, setEditingActivity] = useState<MailActivityDto | null>(
    null,
  );
  const [editActForm, setEditActForm] = useState({
    activityType: 'todo' as MailActivityType,
    summary: '',
    dueDate: '',
    assigneeId: '',
    note: '',
  });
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
      const [msgs, acts, types, stageList, userList] = await Promise.all([
        apiFetch<MailMessageDto[]>(`/chatter/${resModel}/${resId}/messages`),
        apiFetch<MailActivityDto[]>(
          `/chatter/${resModel}/${resId}/activities`,
        ),
        apiFetch<MailActivityTypeDto[]>('/chatter/activity-types').catch(
          () => [],
        ),
        resModel === 'crm.lead'
          ? apiFetch<Array<{ id: string; name: string }>>('/crm/stages').catch(
              () => [],
            )
          : Promise.resolve([]),
        apiFetch<Array<{ id: string; fullName: string; email: string }>>(
          '/crm/assignees',
        ).catch(() => []),
      ]);
      setMessages(msgs);
      setActivities(acts);
      if (types.length > 0) setActivityTypes(types);
      if (userList.length > 0) setAssignees(userList);
      if (stageList.length > 0) {
        setStageNames(
          Object.fromEntries(stageList.map((s) => [s.id, s.name])),
        );
      }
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
      if (editingActivity?.id === id) setEditingActivity(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cập nhật thất bại.');
    }
  };

  const openEditActivity = (a: MailActivityDto) => {
    setError(null);
    setEditActForm({
      activityType: a.activityType,
      summary: a.summary,
      dueDate: a.dueDate.slice(0, 10),
      assigneeId: a.assigneeId,
      note: a.note ?? '',
    });
    setEditingActivity(a);
  };

  const handleSaveEditActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingActivity || !editActForm.summary.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await apiFetch<MailActivityDto>(
        `/chatter/activities/${editingActivity.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            activityType: editActForm.activityType,
            summary: editActForm.summary.trim(),
            dueDate: new Date(`${editActForm.dueDate}T09:00:00.000Z`).toISOString(),
            assigneeId: editActForm.assigneeId || editingActivity.assigneeId,
            note: editActForm.note.trim() || null,
          }),
        },
      );
      setActivities((prev) =>
        prev.map((a) => (a.id === updated.id ? updated : a)),
      );
      setEditingActivity(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không cập nhật được hoạt động.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    if (!window.confirm('Xóa hoạt động này?')) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/chatter/activities/${id}`, { method: 'DELETE' });
      setActivities((prev) => prev.filter((a) => a.id !== id));
      if (editingActivity?.id === id) setEditingActivity(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không xóa được hoạt động.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const formatDueText = (iso: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(iso);
    due.setHours(0, 0, 0, 0);
    const diff = Math.round((due.getTime() - today.getTime()) / 86400000);
    if (diff === 0) return { text: 'Hạn hôm nay', cls: 'text-amber-600' };
    if (diff > 0) return { text: `Còn ${diff} ngày`, cls: 'text-emerald-600' };
    return { text: `Quá hạn ${Math.abs(diff)} ngày`, cls: 'text-rose-600' };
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
                onChange={(e) => {
                  const val = e.target.value as MailActivityType;
                  setActType(val);
                  const found = activityTypes.find((t) => t.code === val);
                  if (found) {
                    if (!actSummary.trim() && found.defaultSummary) {
                      setActSummary(found.defaultSummary);
                    }
                    const d = new Date();
                    d.setDate(d.getDate() + (found.delayDays || 0));
                    setActDueDate(d.toISOString().slice(0, 10));
                  }
                }}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#714b67]"
              >
                {activityTypes.length > 0 ? (
                  activityTypes.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="todo">Việc cần làm</option>
                    <option value="call">Cuộc gọi</option>
                    <option value="email">Email</option>
                    <option value="meeting">Cuộc họp</option>
                  </>
                )}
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
                {activities.map((a) => {
                  const dueMeta = formatDueText(a.dueDate);
                  return (
                  <div
                    key={a.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      a.state === 'done'
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-slate-200 bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200 text-[11px] font-bold text-slate-700">
                        {a.assigneeName.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-slate-500">
                          <span className={`font-semibold ${dueMeta.cls}`}>
                            {dueMeta.text}
                          </span>{' '}
                          cho {a.assigneeName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">{a.summary}</span>
                        </div>
                        {a.note && (
                          <p className="mt-1 whitespace-pre-wrap text-[11px] text-slate-600">
                            {a.note}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {a.state !== 'done' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void markDone(a.id)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                              >
                                <Check className="h-3 w-3" />
                                Hoàn tất
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditActivity(a)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Pencil className="h-3 w-3" />
                                Chỉnh sửa
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              Đã hoàn tất
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </section>
            )}

            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Lịch sử trao đổi & Nhật ký thay đổi
              </h4>
              {messages.length === 0 && (
                <p className="text-xs text-slate-400">Chưa có tin nhắn nào.</p>
              )}
              {messages.map((m) => {
                const visibleDiffs = (m.trackingValues ?? []).filter((tv) => {
                  if (tv.field === 'stageId') {
                    const hasStageName = (m.trackingValues ?? []).some(
                      (x) => x.field === 'stageName',
                    );
                    if (hasStageName) return false;
                    return Boolean(
                      (tv.oldValue && stageNames[String(tv.oldValue)]) ||
                        (tv.newValue && stageNames[String(tv.newValue)]),
                    );
                  }
                  return !HIDDEN_TRACKING_FIELDS.has(tv.field);
                });
                return (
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
                  <p className="whitespace-pre-wrap text-slate-700">
                    {formatSystemBody(m)}
                  </p>
                  {visibleDiffs.length > 0 && (
                    <ul className="mt-2 space-y-0.5 rounded bg-white/80 p-1.5 text-[11px] text-slate-600">
                      {visibleDiffs.map((tv, i) => (
                        <li key={i}>
                          <span className="font-semibold">
                            {formatFieldLabel(tv.field)}:
                          </span>{' '}
                          <span className="line-through opacity-70">
                            {formatTrackedValue(tv.field, tv.oldValue, stageNames)}
                          </span>{' '}
                          →{' '}
                          <span className="font-semibold text-slate-900">
                            {formatTrackedValue(tv.field, tv.newValue, stageNames)}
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
                );
              })}
            </section>
          </>
        )}
      </div>

      {/* Modal: Chỉnh sửa hoạt động (kiểu Odoo) */}
      {editingActivity && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setEditingActivity(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => void handleSaveEditActivity(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Lên lịch hoạt động
              </h3>
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Activity Type Pills */}
            <div className="flex flex-wrap gap-1.5">
              {(activityTypes.length > 0
                ? activityTypes
                : [
                    { id: 'todo', code: 'todo', name: 'Việc cần làm', delayDays: 0 },
                    { id: 'email', code: 'email', name: 'Email', delayDays: 0 },
                    { id: 'call', code: 'call', name: 'Cuộc gọi', delayDays: 0 },
                    { id: 'meeting', code: 'meeting', name: 'Cuộc họp', delayDays: 0 },
                  ]
              ).map((t) => {
                const active = editActForm.activityType === t.code;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setEditActForm((f) => ({ ...f, activityType: t.code }))
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-[#714b67] bg-[#714b67] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tóm tắt *
              </label>
              <input
                required
                value={editActForm.summary}
                onChange={(e) =>
                  setEditActForm((f) => ({ ...f, summary: e.target.value }))
                }
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Ngày đến hạn *
                </label>
                <input
                  type="date"
                  required
                  value={editActForm.dueDate}
                  onChange={(e) =>
                    setEditActForm((f) => ({ ...f, dueDate: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Người phụ trách
                </label>
                <select
                  value={editActForm.assigneeId}
                  onChange={(e) =>
                    setEditActForm((f) => ({
                      ...f,
                      assigneeId: e.target.value,
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  {assignees.length > 0 ? (
                    assignees.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))
                  ) : (
                    <option value={editingActivity.assigneeId}>
                      {editingActivity.assigneeName}
                    </option>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Ghi chú
              </label>
              <textarea
                rows={3}
                value={editActForm.note}
                onChange={(e) =>
                  setEditActForm((f) => ({ ...f, note: e.target.value }))
                }
                placeholder="Ghi chú thêm..."
                className="w-full rounded-md border border-slate-300 p-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#714b67] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void markDone(editingActivity.id)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hoàn tất
                </button>
                <button
                  type="button"
                  onClick={() => setEditingActivity(null)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy bỏ
                </button>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDeleteActivity(editingActivity.id)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa
              </button>
            </div>
          </form>
        </div>
      )}
    </aside>
  );
}
