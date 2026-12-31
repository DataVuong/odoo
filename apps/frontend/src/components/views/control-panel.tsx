'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Filter,
  Kanban,
  Layers,
  List,
  Plus,
  Search,
  Star,
  Table2,
  X,
} from 'lucide-react';

export type ErpViewMode = 'list' | 'kanban' | 'calendar' | 'pivot' | 'graph';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface SearchFilterOption {
  id: string;
  label: string;
}

export interface ControlPanelProps {
  breadcrumbs: BreadcrumbItem[];
  newLabel?: string;
  onNew?: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  filters?: SearchFilterOption[];
  activeFilters?: string[];
  onToggleFilter?: (id: string) => void;
  groupByOptions?: SearchFilterOption[];
  activeGroupBy?: string | null;
  onGroupByChange?: (id: string | null) => void;
  favorites?: SearchFilterOption[];
  onSelectFavorite?: (id: string) => void;
  viewMode: ErpViewMode;
  onViewModeChange: (mode: ErpViewMode) => void;
  enabledViews?: ErpViewMode[];
  extraActions?: React.ReactNode;
  breadcrumbActions?: React.ReactNode;
}

const VIEW_META: Record<
  ErpViewMode,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  list: { label: 'List', icon: List },
  kanban: { label: 'Kanban', icon: Kanban },
  calendar: { label: 'Calendar', icon: Calendar },
  pivot: { label: 'Pivot', icon: Table2 },
  graph: { label: 'Graph', icon: BarChart3 },
};

export function ControlPanel({
  breadcrumbs,
  newLabel = 'Mới',
  onNew,
  searchQuery,
  onSearchChange,
  filters = [],
  activeFilters = [],
  onToggleFilter,
  groupByOptions = [],
  activeGroupBy,
  onGroupByChange,
  favorites = [],
  onSelectFavorite,
  viewMode,
  onViewModeChange,
  enabledViews = ['list', 'kanban', 'calendar', 'pivot', 'graph'],
  extraActions,
  breadcrumbActions,
}: ControlPanelProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!searchBoxRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: New + Breadcrumb */}
        <div className="flex items-center gap-3">
          {onNew && (
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5e3d56]"
            >
              <Plus className="h-3.5 w-3.5" />
              {newLabel}
            </button>
          )}
          <nav className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            {breadcrumbs.map((bc, idx) => (
              <React.Fragment key={`${bc.label}-${idx}`}>
                {idx > 0 && <span className="text-slate-400">/</span>}
                {bc.onClick ? (
                  <button
                    type="button"
                    onClick={bc.onClick}
                    className="text-[#714b67] hover:underline"
                  >
                    {bc.label}
                  </button>
                ) : (
                  <span>{bc.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
          {breadcrumbActions}
        </div>

        {/* Middle: Search Bar with Filter / Group By / Favorites */}
        <div
          ref={searchBoxRef}
          className="relative flex w-full max-w-md items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 focus-within:border-[#714b67] focus-within:ring-2 focus-within:ring-[#714b67]/15"
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <div className="flex flex-1 flex-wrap items-center gap-1">
            {activeFilters.map((fid) => {
              const f = filters.find((item) => item.id === fid);
              if (!f) return null;
              return (
                <span
                  key={fid}
                  className="inline-flex items-center gap-1 rounded bg-[#714b67]/10 px-1.5 py-0.5 text-[11px] font-medium text-[#714b67]"
                >
                  {f.label}
                  <button
                    type="button"
                    onClick={() => onToggleFilter?.(fid)}
                    className="hover:text-rose-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
            {activeGroupBy && (
              <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">
                Nhóm:{' '}
                {groupByOptions.find((g) => g.id === activeGroupBy)?.label ||
                  activeGroupBy}
                <button
                  type="button"
                  onClick={() => onGroupByChange?.(null)}
                  className="hover:text-rose-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm kiếm..."
              className="min-w-[80px] flex-1 bg-transparent py-0.5 text-xs text-slate-800 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            title="Bộ lọc / Nhóm / Yêu thích"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <Filter className="h-3.5 w-3.5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full z-30 mt-1.5 grid w-[340px] grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
              <div>
                <div className="mb-1.5 flex items-center gap-1 font-semibold text-slate-700">
                  <Filter className="h-3 w-3" /> Lọc
                </div>
                <div className="space-y-1">
                  {filters.length === 0 && (
                    <span className="text-[11px] text-slate-400">Trống</span>
                  )}
                  {filters.map((f) => {
                    const active = activeFilters.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onToggleFilter?.(f.id)}
                        className={`block w-full rounded px-2 py-1 text-left text-[11px] ${
                          active
                            ? 'bg-[#714b67]/15 font-semibold text-[#714b67]'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-x border-slate-100 px-2">
                <div className="mb-1.5 flex items-center gap-1 font-semibold text-slate-700">
                  <Layers className="h-3 w-3" /> Nhóm theo
                </div>
                <div className="space-y-1">
                  {groupByOptions.length === 0 && (
                    <span className="text-[11px] text-slate-400">Trống</span>
                  )}
                  {groupByOptions.map((g) => {
                    const active = activeGroupBy === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          onGroupByChange?.(active ? null : g.id)
                        }
                        className={`block w-full rounded px-2 py-1 text-left text-[11px] ${
                          active
                            ? 'bg-sky-100 font-semibold text-sky-800'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1 font-semibold text-slate-700">
                  <Star className="h-3 w-3" /> Yêu thích
                </div>
                <div className="space-y-1">
                  {favorites.length === 0 && (
                    <span className="text-[11px] text-slate-400">Trống</span>
                  )}
                  {favorites.map((fav) => (
                    <button
                      key={fav.id}
                      type="button"
                      onClick={() => {
                        onSelectFavorite?.(fav.id);
                        setMenuOpen(false);
                      }}
                      className="block w-full rounded px-2 py-1 text-left text-[11px] text-slate-600 hover:bg-slate-100"
                    >
                      {fav.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Extra Actions + View Switcher */}
        {(extraActions || enabledViews.length > 0) && (
          <div className="flex items-center gap-2">
            {extraActions}
            {enabledViews.length > 0 && (
              <div className="inline-flex items-center overflow-hidden rounded-md border border-slate-300 bg-white">
                {enabledViews.map((mode) => {
                  const Icon = VIEW_META[mode].icon;
                  const active = viewMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      title={VIEW_META[mode].label}
                      onClick={() => onViewModeChange(mode)}
                      className={`flex h-8 w-8 items-center justify-center border-r border-slate-200 last:border-r-0 transition ${
                        active
                          ? 'bg-[#714b67] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
