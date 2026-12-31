'use client';

import React, { useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Plus } from 'lucide-react';

export interface KanbanColumn<T> {
  id: string;
  title: string;
  accentColor?: 'purple' | 'emerald' | 'sky' | 'amber' | 'rose' | 'slate';
  items: T[];
}

const ACCENT_STYLES: Record<
  NonNullable<KanbanColumn<unknown>['accentColor']>,
  {
    topBar: string;
    bg: string;
    badge: string;
    cardBorder: string;
    dot: string;
  }
> = {
  purple: {
    topBar: 'border-t-[#714b67]',
    bg: 'bg-[#e7dce9]/75',
    badge: 'bg-[#714b67] text-white',
    cardBorder: 'border-l-[#714b67]',
    dot: 'bg-[#714b67]',
  },
  emerald: {
    topBar: 'border-t-emerald-600',
    bg: 'bg-emerald-100/60',
    badge: 'bg-emerald-600 text-white',
    cardBorder: 'border-l-emerald-500',
    dot: 'bg-emerald-600',
  },
  sky: {
    topBar: 'border-t-sky-600',
    bg: 'bg-sky-100/60',
    badge: 'bg-sky-600 text-white',
    cardBorder: 'border-l-sky-500',
    dot: 'bg-sky-600',
  },
  amber: {
    topBar: 'border-t-amber-600',
    bg: 'bg-amber-100/60',
    badge: 'bg-amber-600 text-white',
    cardBorder: 'border-l-amber-500',
    dot: 'bg-amber-600',
  },
  rose: {
    topBar: 'border-t-rose-600',
    bg: 'bg-rose-100/60',
    badge: 'bg-rose-600 text-white',
    cardBorder: 'border-l-rose-500',
    dot: 'bg-rose-600',
  },
  slate: {
    topBar: 'border-t-slate-500',
    bg: 'bg-slate-200/70',
    badge: 'bg-slate-600 text-white',
    cardBorder: 'border-l-slate-500',
    dot: 'bg-slate-500',
  },
};

const DEFAULT_ACCENTS: Array<
  NonNullable<KanbanColumn<unknown>['accentColor']>
> = ['purple', 'sky', 'emerald', 'amber', 'rose', 'slate'];

export interface KanbanBoardViewProps<T extends { id: string }> {
  columns: KanbanColumn<T>[];
  getAmount?: (item: T) => number;
  formatAmount?: (sum: number) => string;
  renderCard: (item: T) => React.ReactNode;
  onMoveCard: (itemId: string, toColumnId: string) => void;
  onQuickAdd?: (columnId: string, title: string) => void;
  renderQuickAdd?: (columnId: string, close: () => void) => React.ReactNode;
  renderColumnActions?: (columnId: string) => React.ReactNode;
  foldedColumns?: string[];
  onUnfold?: (columnId: string) => void;
  onAddColumn?: () => void;
  onCardClick?: (item: T) => void;
}

function DraggableCard<T extends { id: string }>({
  item,
  cardBorderClass,
  children,
  onClick,
}: {
  item: T;
  cardBorderClass: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: item.id,
    });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onClick}
      className={`cursor-grab rounded-lg border border-[#714b67]/15 border-l-[3px] ${cardBorderClass} bg-[#fdfcfe] p-3 shadow-xs transition hover:-translate-y-0.5 hover:border-[#714b67]/30 hover:shadow-md active:cursor-grabbing`}
    >
      {children}
    </div>
  );
}

function DroppableColumn({
  id,
  topBarClass,
  bgClass,
  children,
}: {
  id: string;
  topBarClass: string;
  bgClass: string;
  children: React.ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[calc(100vh-140px)] w-80 shrink-0 flex-col rounded-xl border border-t-[3px] ${topBarClass} p-3 transition ${
        isOver
          ? 'border-[#714b67] bg-[#714b67]/10 ring-2 ring-[#714b67]/20'
          : `border-slate-200/90 ${bgClass}`
      }`}
    >
      {children}
    </div>
  );
}

export function KanbanBoardView<T extends { id: string }>({
  columns,
  getAmount,
  formatAmount = (sum) => sum.toLocaleString('vi-VN'),
  renderCard,
  onMoveCard,
  onQuickAdd,
  renderQuickAdd,
  renderColumnActions,
  foldedColumns = [],
  onUnfold,
  onAddColumn,
  onCardClick,
}: KanbanBoardViewProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const [addingCol, setAddingCol] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const itemId = String(active.id);
    const toColId = String(over.id);
    const sourceCol = columns.find((col) =>
      col.items.some((it) => it.id === itemId),
    );
    if (sourceCol && sourceCol.id !== toColId) {
      onMoveCard(itemId, toColId);
    }
  };

  const submitQuickAdd = (colId: string) => {
    if (quickTitle.trim()) {
      onQuickAdd?.(colId, quickTitle.trim());
    }
    setQuickTitle('');
    setAddingCol(null);
  };

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex min-h-[calc(100vh-100px)] gap-4 overflow-x-auto bg-[#efe9f4] p-4 sm:p-5">
        {columns.map((col, idx) => {
          const accent =
            ACCENT_STYLES[
              col.accentColor || DEFAULT_ACCENTS[idx % DEFAULT_ACCENTS.length]
            ];
          const total = getAmount
            ? col.items.reduce((acc, item) => acc + getAmount(item), 0)
            : null;
          if (foldedColumns.includes(col.id)) return (
            <button key={col.id} type="button" onClick={() => onUnfold?.(col.id)} title="Mở rộng giai đoạn"
              className="self-start rounded-lg border border-slate-300 bg-white p-3 text-xs font-semibold" style={{ writingMode: 'vertical-rl' }}>
              {col.title} · {col.items.length}
            </button>
          );
          return (
            <DroppableColumn
              key={col.id}
              id={col.id}
              topBarClass={accent.topBar}
              bgClass={accent.bg}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${accent.dot}`} />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      {col.title}
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${accent.badge}`}
                    >
                      {col.items.length}
                    </span>
                  </div>
                  {total !== null && (
                    <div className="mt-0.5 text-xs font-semibold text-[#714b67]">
                      {formatAmount(total)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                {renderColumnActions?.(col.id)}
                {(onQuickAdd || renderQuickAdd) && (
                  <button
                    type="button"
                    onClick={() => setAddingCol(col.id)}
                    title="Thêm nhanh"
                    className="rounded p-1 text-slate-500 hover:bg-white hover:text-[#714b67]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
                </div>
              </div>

              {addingCol === col.id && renderQuickAdd && renderQuickAdd(col.id, () => setAddingCol(null))}
              {addingCol === col.id && !renderQuickAdd && (
                <div className="mb-2.5 rounded-lg border border-slate-300 bg-white p-2 shadow-sm">
                  <input
                    autoFocus
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitQuickAdd(col.id);
                      if (e.key === 'Escape') setAddingCol(null);
                    }}
                    placeholder="Tên thẻ mới..."
                    className="w-full rounded border border-slate-200 px-2 py-1 text-xs outline-none focus:border-[#714b67]"
                  />
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => submitQuickAdd(col.id)}
                      className="rounded bg-[#714b67] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Thêm
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCol(null)}
                      className="rounded px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-1 flex-col gap-2.5">
                {col.items.map((item) => (
                  <DraggableCard
                    key={item.id}
                    item={item}
                    cardBorderClass={accent.cardBorder}
                    onClick={() => onCardClick?.(item)}
                  >
                    {renderCard(item)}
                  </DraggableCard>
                ))}
              </div>
            </DroppableColumn>
          );
        })}
        {onAddColumn && (
          <button
            type="button"
            onClick={onAddColumn}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-dashed border-[#714b67]/40 bg-white px-3 text-xs font-semibold text-[#714b67] transition hover:border-[#714b67] hover:bg-[#714b67]/5"
          >
            <Plus className="h-4 w-4" />
            Thêm giai đoạn
          </button>
        )}
      </div>
    </DndContext>
  );
}
