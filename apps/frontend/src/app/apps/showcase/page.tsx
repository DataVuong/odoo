'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import type { IrModuleDto } from '@erp/shared';
import type { ColumnDef } from '@tanstack/react-table';
import { Package } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { ControlPanel, type ErpViewMode } from '@/components/views/control-panel';
import { DataListView } from '@/components/views/data-list-view';
import { FormViewShell } from '@/components/views/form-view-shell';
import type { KanbanColumn } from '@/components/views/kanban-board-view';
import { useAuth } from '@/lib/auth-context';
import { getCategoryBadgeStyle } from '@/lib/category-colors';

const KanbanBoardView = dynamic(
  () =>
    import('@/components/views/kanban-board-view').then(
      (mod) => mod.KanbanBoardView,
    ),
  { ssr: false },
) as typeof import('@/components/views/kanban-board-view').KanbanBoardView;

const CalendarView = dynamic(
  () =>
    import('@/components/views/calendar-view').then((mod) => mod.CalendarView),
  { ssr: false },
);

const PivotGraphView = dynamic(
  () =>
    import('@/components/views/pivot-graph-view').then(
      (mod) => mod.PivotGraphView,
    ),
  { ssr: false },
);

export default function ViewComponentsShowcasePage() {
  const { modules, installModule, uninstallModule } = useAuth();
  const [viewMode, setViewMode] = useState<ErpViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [activeGroupBy, setActiveGroupBy] = useState<string | null>(null);
  const [selectedModule, setSelectedModule] = useState<IrModuleDto | null>(null);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modules.filter((m) => {
      const matchQ =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q);
      const matchFilter =
        activeFilters.length === 0 || activeFilters.includes(m.state);
      return matchQ && matchFilter;
    });
  }, [modules, searchQuery, activeFilters]);

  const listColumns = useMemo<ColumnDef<IrModuleDto, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Tên module',
        cell: (info) => (
          <span className="font-semibold text-slate-900">
            {String(info.getValue())}
          </span>
        ),
      },
      {
        accessorKey: 'key',
        header: 'Mã key',
        cell: (info) => (
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
            {String(info.getValue())}
          </code>
        ),
      },
      {
        accessorKey: 'category',
        header: 'Nhóm',
        cell: (info) => {
          const cat = String(info.getValue());
          const style = getCategoryBadgeStyle(cat);
          return (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${style.badge}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              {cat}
            </span>
          );
        },
      },
      { accessorKey: 'version', header: 'Phiên bản' },
      {
        accessorKey: 'state',
        header: 'Trạng thái',
        cell: (info) => {
          const val = String(info.getValue());
          return (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                val === 'installed'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {val === 'installed' ? 'Đã cài' : 'Chưa cài'}
            </span>
          );
        },
      },
    ],
    [],
  );

  const kanbanColumns = useMemo<KanbanColumn<IrModuleDto>[]>(
    () => [
      {
        id: 'installed',
        title: 'Đã cài đặt',
        accentColor: 'emerald',
        items: filteredModules.filter((m) => m.state === 'installed'),
      },
      {
        id: 'uninstalled',
        title: 'Chưa cài đặt',
        accentColor: 'purple',
        items: filteredModules.filter((m) => m.state !== 'installed'),
      },
    ],
    [filteredModules],
  );

  const pivotData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of filteredModules) {
      counts.set(m.category, (counts.get(m.category) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([label, count]) => ({
      label,
      count,
      value: count,
    }));
  }, [filteredModules]);

  const calendarEvents = useMemo(
    () =>
      filteredModules
        .filter((m) => m.installedAt)
        .map((m) => ({
          id: m.id,
          title: `Cài đặt: ${m.name}`,
          date: m.installedAt as string,
          colorClass: getCategoryBadgeStyle(m.category).badge,
        })),
    [filteredModules],
  );

  const handleMoveCard = async (itemId: string, toColumnId: string) => {
    const mod = modules.find((m) => m.id === itemId);
    if (!mod) return;
    if (toColumnId === 'installed') {
      await installModule(mod.key);
    } else {
      await uninstallModule(mod.key);
    }
  };

  if (selectedModule) {
    return (
      <ProtectedShell>
        <ControlPanel
          breadcrumbs={[
            {
              label: 'Modules (View Showcase)',
              onClick: () => setSelectedModule(null),
            },
            { label: selectedModule.name },
          ]}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            setSelectedModule(null);
            setViewMode(mode);
          }}
        />
        <FormViewShell
          title={selectedModule.name}
          subtitle={`${selectedModule.category} · ${selectedModule.key}`}
          actions={[
            {
              label:
                selectedModule.state === 'installed'
                  ? 'Gỡ cài đặt'
                  : 'Cài đặt',
              variant:
                selectedModule.state === 'installed' ? 'danger' : 'primary',
              onClick: async () => {
                if (selectedModule.state === 'installed') {
                  const res = await uninstallModule(selectedModule.key);
                  setSelectedModule(res.module);
                } else {
                  const res = await installModule(selectedModule.key);
                  setSelectedModule(res.module);
                }
              },
            },
            {
              label: 'Quay lại',
              onClick: () => setSelectedModule(null),
            },
          ]}
          statuses={[
            { id: 'uninstalled', label: 'Chưa cài' },
            { id: 'installed', label: 'Đã cài đặt' },
          ]}
          activeStatus={selectedModule.state}
          smartButtons={[
            {
              label: 'Phụ thuộc',
              value: selectedModule.depends.length,
              icon: <Package className="h-4 w-4" />,
            },
            {
              label: 'Quyền hạn',
              value: selectedModule.permissions.length,
            },
          ]}
          leftFields={
            <div className="space-y-2 text-xs">
              <div>
                <span className="font-semibold text-slate-500">Key: </span>
                <span className="text-slate-900">{selectedModule.key}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">
                  Phiên bản:{' '}
                </span>
                <span className="text-slate-900">{selectedModule.version}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Mô tả: </span>
                <span className="text-slate-700">{selectedModule.summary}</span>
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-2 text-xs">
              <div>
                <span className="font-semibold text-slate-500">Nhóm: </span>
                <span className="text-slate-900">
                  {selectedModule.category}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">
                  Auto Install:{' '}
                </span>
                <span className="text-slate-900">
                  {selectedModule.autoInstall ? 'Có' : 'Không'}
                </span>
              </div>
            </div>
          }
          tabs={[
            {
              id: 'deps',
              label: 'Phụ thuộc (depends)',
              content: (
                <div className="flex flex-wrap gap-2 text-xs">
                  {selectedModule.depends.length === 0 ? (
                    <span className="text-slate-400">Không có phụ thuộc.</span>
                  ) : (
                    selectedModule.depends.map((d) => (
                      <span
                        key={d}
                        className="rounded bg-slate-100 px-2 py-1 font-medium text-slate-700"
                      >
                        {d}
                      </span>
                    ))
                  )}
                </div>
              ),
            },
            {
              id: 'perms',
              label: 'Quyền hạn',
              content: (
                <div className="flex flex-wrap gap-2 text-xs">
                  {selectedModule.permissions.map((p) => (
                    <code
                      key={p}
                      className="rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-700"
                    >
                      {p}
                    </code>
                  ))}
                </div>
              ),
            },
          ]}
          chatter={{ resModel: 'ir.module', resId: selectedModule.id }}
        />
      </ProtectedShell>
    );
  }

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbs={[{ label: 'Modules (Generic View Components)' }]}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          { id: 'installed', label: 'Đã cài đặt' },
          { id: 'uninstalled', label: 'Chưa cài đặt' },
        ]}
        activeFilters={activeFilters}
        onToggleFilter={(id) =>
          setActiveFilters((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          )
        }
        groupByOptions={[
          { id: 'category', label: 'Nhóm' },
          { id: 'state', label: 'Trạng thái' },
        ]}
        activeGroupBy={activeGroupBy}
        onGroupByChange={setActiveGroupBy}
        favorites={[
          { id: 'installed_only', label: 'Chỉ module đã cài' },
          { id: 'reset', label: 'Xóa bộ lọc' },
        ]}
        onSelectFavorite={(id) => {
          if (id === 'installed_only') setActiveFilters(['installed']);
          else {
            setActiveFilters([]);
            setActiveGroupBy(null);
            setSearchQuery('');
          }
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {viewMode === 'list' && (
        <DataListView
          data={filteredModules}
          columns={listColumns}
          groupBy={activeGroupBy}
          onRowClick={setSelectedModule}
          bulkActions={[
            {
              label: 'Cài đặt đã chọn',
              onClick: async (rows) => {
                for (const r of rows) {
                  if (r.state !== 'installed') await installModule(r.key);
                }
              },
            },
          ]}
        />
      )}

      {viewMode === 'kanban' && (
        <KanbanBoardView
          columns={kanbanColumns}
          onMoveCard={(id, col) => void handleMoveCard(id, col)}
          onCardClick={setSelectedModule}
          renderCard={(m) => {
            const catStyle = getCategoryBadgeStyle(m.category);
            return (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate text-[13px] font-bold text-slate-900">
                    {m.name}
                  </div>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                    v{m.version}
                  </span>
                </div>
                <div className="mt-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${catStyle.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
                    {m.category}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  {m.summary}
                </p>
              </div>
            );
          }}
        />
      )}

      {viewMode === 'calendar' && <CalendarView events={calendarEvents} />}

      {(viewMode === 'pivot' || viewMode === 'graph') && (
        <PivotGraphView
          mode={viewMode}
          title="Thống kê module theo nhóm"
          valueLabel="Số module"
          data={pivotData}
        />
      )}
    </ProtectedShell>
  );
}
