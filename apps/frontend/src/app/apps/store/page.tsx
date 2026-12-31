'use client';

import React, { useMemo, useState } from 'react';
import { MODULE_CATEGORIES, type IrModuleDto } from '@erp/shared';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Folder,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { ModuleIcon } from '@/lib/module-icon';

const CATEGORY_ICON_STYLES: Record<string, string> = {
  'Core & Master Data': 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100',
  'Sales & Revenue': 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100',
  'Finance & Accounting': 'bg-amber-50 text-amber-600 ring-1 ring-amber-100',
  'Inventory & Manufacturing': 'bg-orange-50 text-orange-600 ring-1 ring-orange-100',
  'Website & Digital': 'bg-cyan-50 text-cyan-600 ring-1 ring-cyan-100',
  Marketing: 'bg-pink-50 text-pink-600 ring-1 ring-pink-100',
  Services: 'bg-teal-50 text-teal-600 ring-1 ring-teal-100',
  'Human Resources': 'bg-violet-50 text-violet-600 ring-1 ring-violet-100',
  'Productivity & Studio': 'bg-fuchsia-50 text-fuchsia-600 ring-1 ring-fuchsia-100',
};

type StateFilter = 'all' | 'installed' | 'uninstalled';

export default function AppsStorePage() {
  const { modules, installModule, uninstallModule } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [infoModule, setInfoModule] = useState<IrModuleDto | null>(null);
  const [confirmModule, setConfirmModule] = useState<IrModuleDto | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modules.filter((m) => {
      const matchCat =
        selectedCategory === 'ALL' || m.category === selectedCategory;
      const matchState = stateFilter === 'all' || m.state === stateFilter;
      const matchQ =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q);
      return matchCat && matchState && matchQ;
    });
  }, [modules, selectedCategory, stateFilter, query]);

  const handleToggle = async (mod: IrModuleDto) => {
    setBusyKey(mod.key);
    setFeedback(null);
    try {
      if (mod.state === 'installed') {
        const res = await uninstallModule(mod.key);
        setFeedback({
          type: 'success',
          message: `Đã gỡ cài đặt "${res.module.name}".`,
        });
      } else {
        const res = await installModule(mod.key);
        const extra =
          res.affectedModules.length > 1
            ? ` (kèm phụ thuộc: ${res.affectedModules.join(', ')})`
            : '';
        setFeedback({
          type: 'success',
          message: `Đã cài đặt "${res.module.name}"${extra}.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError ? err.message : 'Thao tác module thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <ProtectedShell>
      {/* Balanced Light Control Bar */}
      <div className="border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left title */}
          <div className="flex items-center gap-2">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Mở thanh danh mục"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <h1 className="text-[15px] font-bold text-slate-900">
              Cửa hàng Ứng dụng
            </h1>
          </div>

          {/* Center Search Bar with Filter Chips */}
          <div className="flex w-full max-w-xl flex-1 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 focus-within:border-[#714b67] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#714b67]/15">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {stateFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 rounded bg-[#714b67] px-2 py-0.5 text-[11px] font-medium text-white">
                {stateFilter === 'installed' ? 'Đã cài đặt' : 'Chưa cài'}
                <button
                  type="button"
                  onClick={() => setStateFilter('all')}
                  className="hover:text-rose-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedCategory !== 'ALL' && (
              <span className="inline-flex items-center gap-1 rounded bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {selectedCategory}
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className="hover:text-rose-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm kiếm ứng dụng..."
              className="min-w-[100px] flex-1 bg-transparent py-0.5 text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>

          {/* Right Pager + View Toggle */}
          <div className="flex items-center gap-2.5 text-xs text-slate-500">
            <span className="tabular-nums font-medium">
              {filtered.length > 0 ? `1-${filtered.length}` : '0'} /{' '}
              {modules.length}
            </span>
            <div className="inline-flex overflow-hidden rounded-md border border-slate-200 bg-white">
              <button
                type="button"
                disabled
                className="border-r border-slate-200 p-1.5 text-slate-300"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled
                className="p-1.5 text-slate-300"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="inline-flex overflow-hidden rounded-md border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Lưới"
                className={`border-r border-slate-200 p-1.5 transition ${
                  viewMode === 'grid'
                    ? 'bg-[#714b67] text-white'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="Danh sách"
                className={`p-1.5 transition ${
                  viewMode === 'list'
                    ? 'bg-[#714b67] text-white'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex min-h-[calc(100vh-98px)]">
        {/* Flush Left Light Sidebar */}
        {sidebarOpen && (
          <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white px-3 py-3.5 md:block">
            <div className="mb-2 flex items-center justify-between px-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Folder className="h-3.5 w-3.5 text-[#714b67]" />
                Ứng dụng
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Thu gọn"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-0.5">
              {(
                [
                  { id: 'all', label: 'Tất cả ứng dụng' },
                  { id: 'installed', label: 'Đã cài đặt' },
                  { id: 'uninstalled', label: 'Chưa cài đặt' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStateFilter(item.id)}
                  className={`flex h-8 w-full items-center rounded-md px-2.5 text-left text-[13px] transition ${
                    stateFilter === item.id
                      ? 'bg-[#714b67]/10 font-semibold text-[#714b67]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-5 mb-2 flex items-center gap-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Folder className="h-3.5 w-3.5 text-[#714b67]" />
              Danh mục
            </div>

            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`flex h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left text-[13px] transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#714b67]/10 font-semibold text-[#714b67]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>Tất cả</span>
                <span className="shrink-0 text-[11px] font-medium tabular-nums text-slate-500">
                  {modules.length}
                </span>
              </button>

              {MODULE_CATEGORIES.map((category) => {
                const count = modules.filter(
                  (m) => m.category === category,
                ).length;
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`flex h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left text-[13px] transition ${
                      active
                        ? 'bg-[#714b67]/10 font-semibold text-[#714b67]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{category}</span>
                    <span className="shrink-0 text-[11px] font-medium tabular-nums text-slate-400">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Right Full-Width Content Grid */}
        <section className="flex-1 min-w-0 bg-[#f6f7f9] p-4">
          {feedback && (
            <div
              className={`mb-3.5 flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span>{feedback.message}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Không tìm thấy ứng dụng phù hợp.
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((mod) => {
                const isInstalled = mod.state === 'installed';
                const isBusy = busyKey === mod.key;
                const iconStyle =
                  CATEGORY_ICON_STYLES[mod.category] ||
                  'bg-[#714b67]/10 text-[#714b67] ring-1 ring-[#714b67]/15';

                return (
                  <article
                    key={mod.id}
                    className="group relative flex gap-3 rounded-lg border border-slate-200/90 bg-white p-3.5 shadow-2xs transition hover:border-slate-300 hover:shadow-sm"
                  >
                    {/* App Icon */}
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${iconStyle}`}
                    >
                      <ModuleIcon name={mod.icon} className="h-6 w-6" />
                    </div>

                    {/* Text + Inline Buttons */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-1">
                          <h2 className="truncate text-[14px] font-bold text-slate-900">
                            {mod.name}
                          </h2>
                          <button
                            type="button"
                            onClick={() => setInfoModule(mod)}
                            title="Thông tin phân hệ"
                            className="-mr-1 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-slate-500">
                          {mod.summary}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {isInstalled ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmModule(mod)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200 disabled:opacity-60"
                            title="Bấm để gỡ cài đặt"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            Đã cài đặt
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmModule(mod)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#714b67] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#5e3d56] disabled:opacity-60"
                          >
                            {isBusy && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            Cài đặt
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setInfoModule(mod)}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          Thông tin Phân hệ
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Ứng dụng</th>
                    <th className="px-4 py-2.5">Danh mục</th>
                    <th className="px-4 py-2.5">Phiên bản</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((mod) => {
                    const isInstalled = mod.state === 'installed';
                    const isBusy = busyKey === mod.key;
                    return (
                      <tr key={mod.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {mod.name}
                          <div className="text-[11px] font-normal text-slate-500">
                            {mod.summary}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {mod.category}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          v{mod.version}
                        </td>
                        <td className="px-4 py-2.5">
                          {isInstalled ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                              Đã cài đặt
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                              Chưa cài
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmModule(mod)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              isInstalled
                                ? 'border border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                                : 'bg-[#714b67] text-white hover:bg-[#5e3d56]'
                            }`}
                          >
                            {isInstalled ? 'Gỡ cài đặt' : 'Cài đặt'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Module Info Modal */}
      {infoModule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={() => setInfoModule(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-lg ${
                    CATEGORY_ICON_STYLES[infoModule.category] ||
                    'bg-[#714b67]/10 text-[#714b67]'
                  }`}
                >
                  <ModuleIcon name={infoModule.icon} className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {infoModule.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {infoModule.category} · <code>{infoModule.key}</code> · v
                    {infoModule.version}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoModule(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-[13px] leading-relaxed text-slate-600">
              {infoModule.summary}
            </p>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div>
                <span className="text-slate-500">Phụ thuộc: </span>
                {infoModule.depends.length > 0 ? (
                  <span className="font-medium text-slate-800">
                    {infoModule.depends.join(', ')}
                  </span>
                ) : (
                  <span className="text-slate-400">Không có</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">Trạng thái: </span>
                <span className="font-medium text-slate-800">
                  {infoModule.state === 'installed' ? 'Đã cài đặt' : 'Chưa cài'}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInfoModule(null)}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={busyKey === infoModule.key}
                onClick={() => {
                  const target = infoModule;
                  setInfoModule(null);
                  setConfirmModule(target);
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                  infoModule.state === 'installed'
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-[#714b67] text-white hover:bg-[#5e3d56]'
                }`}
              >
                {infoModule.state === 'installed' ? 'Gỡ cài đặt' : 'Cài đặt'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Install / Uninstall Modal */}
      {confirmModule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (!busyKey) setConfirmModule(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                {confirmModule.state === 'installed'
                  ? 'Xác nhận gỡ cài đặt phân hệ'
                  : 'Xác nhận cài đặt phân hệ'}
              </h3>
              <button
                type="button"
                disabled={busyKey === confirmModule.key}
                onClick={() => setConfirmModule(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              {confirmModule.state === 'installed' ? (
                <>
                  Bạn có đồng ý <strong>gỡ cài đặt</strong> phân hệ{' '}
                  <strong className="text-slate-900">
                    {confirmModule.name}
                  </strong>{' '}
                  (<code>{confirmModule.key}</code>) không? Các màn hình thuộc
                  phân hệ này sẽ tạm ẩn khỏi App Switcher.
                </>
              ) : (
                <>
                  Bạn có đồng ý <strong>cài đặt</strong> phân hệ{' '}
                  <strong className="text-slate-900">
                    {confirmModule.name}
                  </strong>{' '}
                  (<code>{confirmModule.key}</code>) không?
                  {confirmModule.depends.length > 0 && (
                    <span className="mt-1.5 block text-slate-500">
                      Các phân hệ phụ thuộc sẽ được cài kèm nếu chưa có:{' '}
                      <strong>{confirmModule.depends.join(', ')}</strong>.
                    </span>
                  )}
                </>
              )}
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyKey === confirmModule.key}
                onClick={() => setConfirmModule(null)}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyKey === confirmModule.key}
                onClick={async () => {
                  const target = confirmModule;
                  await handleToggle(target);
                  setConfirmModule(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60 ${
                  confirmModule.state === 'installed'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#714b67] hover:bg-[#5e3d56]'
                }`}
              >
                {busyKey === confirmModule.key && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}
    </ProtectedShell>
  );
}
