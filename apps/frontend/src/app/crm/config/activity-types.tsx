'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { MailActivityTypeDto } from '@erp/shared';
import { Copy, Download, Plus, Settings, Trash2, X } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';

export function ActivityTypesConfig() {
  const [types, setTypes] = useState<MailActivityTypeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useState({
    name: '',
    defaultSummary: '',
    delayDays: '0',
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionOpen, setActionOpen] = useState(false);
  const [editing, setEditing] = useState<MailActivityTypeDto | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    defaultSummary: '',
    delayDays: '0',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<MailActivityTypeDto[]>('/chatter/activity-types');
      setTypes(list);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không tải được loại hoạt động.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.name.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch<MailActivityTypeDto>('/chatter/activity-types', {
        method: 'POST',
        body: JSON.stringify({
          name: newForm.name.trim(),
          defaultSummary: newForm.defaultSummary.trim() || newForm.name.trim(),
          delayDays: Number(newForm.delayDays) || 0,
        }),
      });
      setNewForm({ name: '', defaultSummary: '', delayDays: '0' });
      setCreating(false);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thêm được loại hoạt động.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editForm.name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch<MailActivityTypeDto>(
        `/chatter/activity-types/${editing.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editForm.name.trim(),
            defaultSummary: editForm.defaultSummary.trim() || null,
            delayDays: Number(editForm.delayDays) || 0,
          }),
        },
      );
      setEditing(null);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không cập nhật được loại hoạt động.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/chatter/activity-types/${id}`, { method: 'DELETE' });
      setEditing(null);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không xóa được loại hoạt động.',
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedItems = types.filter((t) => selectedIds.includes(t.id));

  const handleDeleteSelected = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Xóa ${selectedIds.length} loại hoạt động đã chọn?`))
      return;
    setActionOpen(false);
    setSaving(true);
    setError(null);
    try {
      await Promise.all(
        selectedIds.map((id) =>
          apiFetch(`/chatter/activity-types/${id}`, { method: 'DELETE' }),
        ),
      );
      setSelectedIds([]);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không xóa được các loại hoạt động đã chọn.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateSelected = async () => {
    setActionOpen(false);
    setSaving(true);
    setError(null);
    try {
      const used = new Set(types.map((t) => t.name.trim().toLowerCase()));
      for (const t of selectedItems) {
        let candidate = `${t.name} (Bản sao)`;
        let seq = 2;
        while (used.has(candidate.toLowerCase())) {
          candidate = `${t.name} (Bản sao ${seq})`;
          seq += 1;
        }
        used.add(candidate.toLowerCase());
        await apiFetch('/chatter/activity-types', {
          method: 'POST',
          body: JSON.stringify({
            name: candidate,
            defaultSummary: t.defaultSummary ?? candidate,
            delayDays: t.delayDays,
          }),
        });
      }
      setSelectedIds([]);
      await loadAll();
      setNotice(`Đã nhân bản ${selectedItems.length} loại hoạt động.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không nhân bản được loại hoạt động.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportSelected = () => {
    const csv = [
      '"Tên","Tóm tắt mặc định","Đã lên kế hoạch trong (ngày)"',
      ...selectedItems.map(
        (t) =>
          `"${t.name.replace(/"/g, '""')}","${(t.defaultSummary ?? '').replace(/"/g, '""')}","${t.delayDays}"`,
      ),
    ].join('\r\n');
    const url = URL.createObjectURL(
      new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'loai-hoat-dong.csv';
    a.click();
    URL.revokeObjectURL(url);
    setActionOpen(false);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5e3d56]"
          >
            <Plus className="h-3.5 w-3.5" /> Mới
          </button>
          <h1 className="text-sm font-semibold text-slate-900">
            Loại hoạt động
          </h1>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#714b67]/40 bg-[#714b67]/10 px-2.5 py-1 text-xs font-semibold text-[#714b67]">
              {selectedIds.length} đã chọn
              <button
                type="button"
                aria-label="Bỏ chọn"
                onClick={() => {
                  setSelectedIds([]);
                  setActionOpen(false);
                }}
                className="hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
            <div
              className="relative"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setActionOpen(false);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setActionOpen(false);
                }
              }}
            >
              <button
                type="button"
                aria-expanded={actionOpen}
                onClick={() => setActionOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-3.5 w-3.5" /> Tác vụ
              </button>
              {actionOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-44 rounded-lg border border-slate-200 bg-white p-1 text-xs text-slate-700 shadow-lg">
                  <button
                    type="button"
                    onClick={handleExportSelected}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-500" /> Xuất
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDuplicateSelected()}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-slate-100"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-500" /> Nhân bản
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDeleteSelected()}
                    className="mt-0.5 flex w-full items-center gap-2 rounded border-t border-slate-100 px-3 py-2 text-left text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <span className="text-xs font-medium text-slate-500">
          {types.length ? `1-${types.length} / ${types.length}` : '0 / 0'}
        </span>
      </div>

      {error && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700 sm:px-6">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex w-full items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700 sm:px-6">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {creating && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-6"
        >
          <input
            autoFocus
            required
            placeholder="Tên loại hoạt động (vd: Demo sản phẩm)"
            value={newForm.name}
            onChange={(e) =>
              setNewForm((f) => ({ ...f, name: e.target.value }))
            }
            className="min-w-[200px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            placeholder="Tóm tắt mặc định"
            value={newForm.defaultSummary}
            onChange={(e) =>
              setNewForm((f) => ({ ...f, defaultSummary: e.target.value }))
            }
            className="min-w-[180px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <input
              type="number"
              min={0}
              max={365}
              value={newForm.delayDays}
              onChange={(e) =>
                setNewForm((f) => ({ ...f, delayDays: e.target.value }))
              }
              className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <span>ngày</span>
          </div>
          <button
            type="submit"
            disabled={saving || !newForm.name.trim()}
            className="rounded-md bg-[#714b67] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
          >
            Lưu
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false);
              setNewForm({ name: '', defaultSummary: '', delayDays: '0' });
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Hủy
          </button>
        </form>
      )}

      <div className="overflow-x-auto bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="w-10 px-4 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  checked={
                    types.length > 0 && selectedIds.length === types.length
                  }
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked ? types.map((t) => t.id) : [],
                    )
                  }
                  className="rounded border-slate-300"
                />
              </th>
              <th className="px-2 py-2.5">Tên</th>
              <th className="px-2 py-2.5">Tóm tắt mặc định</th>
              <th className="px-2 py-2.5 text-right">Đã lên kế hoạch trong</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  Đang tải loại hoạt động...
                </td>
              </tr>
            ) : types.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  Chưa có loại hoạt động nào. Bấm &quot;Mới&quot; để thêm.
                </td>
              </tr>
            ) : (
              types.map((t) => {
                const checked = selectedIds.includes(t.id);
                return (
                  <tr
                    key={t.id}
                    onClick={() => {
                      setEditing(t);
                      setEditForm({
                        name: t.name,
                        defaultSummary: t.defaultSummary ?? '',
                        delayDays: String(t.delayDays),
                      });
                    }}
                    className={`cursor-pointer transition ${
                      checked ? 'bg-[#714b67]/5' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td
                      className="w-10 px-4 py-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(t.id)}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="px-2 py-2.5 font-medium text-slate-800">
                      {t.name}
                    </td>
                    <td className="px-2 py-2.5 text-slate-600">
                      {t.defaultSummary || '—'}
                    </td>
                    <td className="px-2 py-2.5 text-right text-slate-600">
                      {t.delayDays} ngày
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => void handleUpdate(e)}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Chỉnh sửa loại hoạt động
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên loại hoạt động *
              </label>
              <input
                autoFocus
                required
                value={editForm.name}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, name: e.target.value }))
                }
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tóm tắt mặc định
              </label>
              <input
                value={editForm.defaultSummary}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, defaultSummary: e.target.value }))
                }
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Đã lên kế hoạch trong (ngày)
              </label>
              <input
                type="number"
                min={0}
                max={365}
                value={editForm.delayDays}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, delayDays: e.target.value }))
                }
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  if (window.confirm(`Xóa loại hoạt động "${editing.name}"?`)) {
                    void handleDelete(editing.id);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
