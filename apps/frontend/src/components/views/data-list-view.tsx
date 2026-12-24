'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getGroupedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type GroupingState,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
} from 'lucide-react';

export interface BulkAction<T> {
  label: string;
  variant?: 'default' | 'danger';
  onClick: (rows: T[]) => void;
}

export interface DataListViewProps<T extends { id: string }> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  bulkActions?: BulkAction<T>[];
  enableCsvExport?: boolean;
  csvFileName?: string;
  groupBy?: string | null;
  pageSize?: number;
  onRowClick?: (row: T) => void;
}

function exportRowsToCsv<T extends Record<string, unknown>>(
  rows: T[],
  fileName: string,
) {
  if (rows.length === 0) return;
  const keys = Object.keys(rows[0]).filter(
    (k) => typeof rows[0][k] !== 'object' || rows[0][k] === null,
  );
  const escapeCell = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    keys.map(escapeCell).join(','),
    ...rows.map((r) => keys.map((k) => escapeCell(r[k])).join(',')),
  ].join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function buildPageNumbers(current: number, total: number): Array<number | '...'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | '...'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('...');
  pages.push(total);
  return pages;
}

export function DataListView<T extends { id: string }>({
  data,
  columns,
  bulkActions = [],
  enableCsvExport = true,
  csvFileName = 'export.csv',
  groupBy,
  pageSize = 19,
  onRowClick,
}: DataListViewProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize,
  });
  const grouping = useMemo<GroupingState>(
    () => (groupBy ? [groupBy] : []),
    [groupBy],
  );

  useEffect(() => {
    setPagination((prev) => {
      const maxPage = Math.max(0, Math.ceil(data.length / prev.pageSize) - 1);
      return prev.pageIndex > maxPage ? { ...prev, pageIndex: 0 } : prev;
    });
  }, [data.length]);

  const selectionColumn = useMemo<ColumnDef<T, unknown>>(
    () => ({
      id: '_select',
      header: ({ table }) => (
        <input
          type="checkbox"
          checked={table.getIsAllPageRowsSelected()}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
          onClick={(e) => e.stopPropagation()}
          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#714b67]"
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
          onClick={(e) => e.stopPropagation()}
          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#714b67]"
        />
      ),
      enableSorting: false,
    }),
    [],
  );

  const allColumns = useMemo(
    () => [selectionColumn, ...columns],
    [selectionColumn, columns],
  );

  const table = useReactTable({
    data,
    columns: allColumns,
    state: {
      sorting,
      rowSelection,
      grouping,
      pagination,
    },
    autoResetPageIndex: false,
    enableRowSelection: true,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const selectedRows = table
    .getSelectedRowModel()
    .rows.map((r) => r.original);

  return (
    <div className="flex min-h-[calc(100vh-100px)] flex-col bg-[#fbf9fc]">
      {selectedRows.length > 0 && (bulkActions.length > 0 || enableCsvExport) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#714b67]/20 bg-[#714b67]/5 px-4 py-2 text-xs sm:px-6">
          <span className="font-semibold text-[#714b67]">
            Đã chọn {selectedRows.length} bản ghi
          </span>
          <div className="flex flex-wrap gap-2">
            {enableCsvExport && (
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    selectedRows as unknown as Array<Record<string, unknown>>,
                    csvFileName,
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
            {bulkActions.map((act) => (
              <button
                key={act.label}
                type="button"
                onClick={() => act.onClick(selectedRows)}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  act.variant === 'danger'
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {act.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-[#714b67]/20 bg-[#efe8f2] text-[11px] font-semibold uppercase tracking-wide text-[#4e3147]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const isSelect = header.column.id === '_select';
                  return (
                    <th
                      key={header.id}
                      className={`whitespace-nowrap py-2.5 ${
                        isSelect ? 'w-11 pl-4 pr-2 sm:pl-6' : 'px-4'
                      }`}
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          disabled={!canSort}
                          onClick={header.column.getToggleSortingHandler()}
                          className={`inline-flex items-center gap-1 ${
                            canSort ? 'cursor-pointer hover:text-slate-900' : ''
                          }`}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          {canSort && (
                            <ArrowUpDown className="h-3 w-3 opacity-50" />
                          )}
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#714b67]/10">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td
                  colSpan={allColumns.length}
                  className="px-4 py-12 text-center text-slate-400"
                >
                  Không có dữ liệu.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => {
                const isGrouped = row.getIsGrouped();
                return (
                  <tr
                    key={row.id}
                    onClick={() => {
                      if (isGrouped) {
                        row.toggleExpanded();
                      } else {
                        onRowClick?.(row.original);
                      }
                    }}
                    className={`transition ${
                      isGrouped
                        ? 'cursor-pointer bg-[#efe8f2]/70 font-semibold text-slate-800'
                        : onRowClick
                          ? 'cursor-pointer hover:bg-[#efe8f2]/65'
                          : 'hover:bg-[#efe8f2]/45'
                    }`}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const isSelect = cell.column.id === '_select';
                      return (
                        <td
                          key={cell.id}
                          className={`whitespace-nowrap py-2.5 ${
                            isSelect ? 'w-11 pl-4 pr-2 sm:pl-6' : 'px-4'
                          }`}
                        >
                          {cell.getIsGrouped() ? (
                            <span>
                              {String(cell.getValue())} ({row.subRows.length})
                            </span>
                          ) : cell.getIsAggregated() ? (
                            flexRender(
                              cell.column.columnDef.aggregatedCell ??
                                cell.column.columnDef.cell,
                              cell.getContext(),
                            )
                          ) : cell.getIsPlaceholder() ? null : (
                            flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Smart Bottom Sticky Pagination Bar */}
      {(() => {
        const pageIndex = table.getState().pagination.pageIndex;
        const curSize = table.getState().pagination.pageSize;
        const totalPages = Math.max(1, table.getPageCount());
        const startItem = data.length === 0 ? 0 : pageIndex * curSize + 1;
        const endItem = Math.min(data.length, (pageIndex + 1) * curSize);
        const pageNumbers = buildPageNumbers(pageIndex + 1, totalPages);

        return (
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-[#714b67]/20 bg-[#efe8f2] px-4 py-2 text-xs text-[#4e3147] backdrop-blur-xs sm:px-6">
            <div className="flex items-center gap-3 pl-8 sm:pl-0">
              <span className="tabular-nums">
                Hiển thị{' '}
                <strong className="text-slate-900">
                  {startItem}–{endItem}
                </strong>{' '}
                / <strong className="text-slate-900">{data.length}</strong> bản
                ghi
              </span>
              <select
                value={curSize >= data.length && data.length > 50 ? 'all' : String(curSize)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'all') {
                    setPagination({
                      pageIndex: 0,
                      pageSize: Math.max(1, data.length),
                    });
                  } else {
                    setPagination({ pageIndex: 0, pageSize: Number(val) });
                  }
                }}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-[#714b67]"
              >
                <option value="19">19 dòng / trang</option>
                <option value="25">25 dòng / trang</option>
                <option value="50">50 dòng / trang</option>
                <option value="all">Tất cả ({data.length})</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Trang đầu"
                disabled={!table.getCanPreviousPage()}
                onClick={() => table.setPageIndex(0)}
                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Trang trước"
                disabled={!table.getCanPreviousPage()}
                onClick={() => table.previousPage()}
                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              {pageNumbers.map((p, idx) =>
                p === '...' ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-1.5 text-slate-400"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => table.setPageIndex(p - 1)}
                    className={`min-w-[28px] rounded-md px-2 py-1 text-xs font-medium tabular-nums transition ${
                      p === pageIndex + 1
                        ? 'bg-[#714b67] text-white shadow-2xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ),
              )}

              <button
                type="button"
                title="Trang sau"
                disabled={!table.getCanNextPage()}
                onClick={() => table.nextPage()}
                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Trang cuối"
                disabled={!table.getCanNextPage()}
                onClick={() => table.setPageIndex(totalPages - 1)}
                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
