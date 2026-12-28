'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD or ISO
  colorClass?: string;
}

export interface CalendarViewProps {
  events: CalendarEventItem[];
  onEventClick?: (event: CalendarEventItem) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MAX_VISIBLE_EVENTS = 2;

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeEventDateKey(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw.slice(0, 10) : toLocalDateKey(parsed);
}

export function CalendarView({ events, onEventClick }: CalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [expandedDay, setExpandedDay] = useState<{
    key: string;
    label: string;
    items: CalendarEventItem[];
  } | null>(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const days = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({
        date: new Date(year, month, -i),
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextDay = cells.length - startOffset - daysInMonth + 1;
      cells.push({
        date: new Date(year, month + 1, nextDay),
        inMonth: false,
      });
    }
    return cells;
  }, [year, month]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const key = normalizeEventDateKey(ev.date);
      const list = map.get(key) || [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const todayKey = toLocalDateKey(new Date());
  const rowCount = days.length / 7;

  return (
    <div className="flex h-[calc(100vh-100px)] flex-col bg-[#fbf9fc]">
      {/* Calendar Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#714b67]/20 bg-[#f4eef7] px-4 py-2.5 sm:px-6">
        <h3 className="text-sm font-bold text-slate-900">
          Tháng {month + 1} / {year}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="grid shrink-0 grid-cols-7 border-b border-[#714b67]/20 bg-[#ece4f0] text-center text-[11px] font-semibold uppercase tracking-wide text-[#4e3147]">
        {WEEKDAYS.map((wd, idx) => (
          <div
            key={wd}
            className={`border-r border-slate-200/80 py-2 last:border-r-0 ${
              idx >= 5 ? 'text-slate-400' : ''
            }`}
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Full-Height Equal-Row Calendar Grid */}
      <div
        className="grid flex-1 grid-cols-7 overflow-hidden"
        style={{ gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))` }}
      >
        {days.map((cell, idx) => {
          const key = toLocalDateKey(cell.date);
          const dayEvents = eventsByDate.get(key) || [];
          const visibleEvents = dayEvents.slice(0, MAX_VISIBLE_EVENTS);
          const hiddenCount = dayEvents.length - visibleEvents.length;
          const isToday = key === todayKey;
          const isWeekend = idx % 7 >= 5;

          return (
            <div
              key={key}
              onClick={() =>
                setExpandedDay({
                  key,
                  label: cell.date.toLocaleDateString('vi-VN'),
                  items: dayEvents,
                })
              }
              className={`flex cursor-pointer flex-col overflow-hidden border-b border-r border-[#714b67]/10 p-2 text-xs transition hover:bg-[#714b67]/[0.04] last:border-r-0 ${
                !cell.inMonth
                  ? 'bg-[#f1ecf4]/80 text-slate-400'
                  : isToday
                    ? 'bg-[#efe6f3] text-slate-900'
                    : isWeekend
                      ? 'bg-[#f7f3f9] text-slate-700'
                      : 'bg-[#fcfbfd] text-slate-800'
              }`}
            >
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                    isToday ? 'bg-[#714b67] text-white shadow-2xs' : ''
                  }`}
                >
                  {cell.date.getDate()}
                </span>
                {dayEvents.length > 0 && (
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {dayEvents.length}
                  </span>
                )}
              </div>

              <div className="flex-1 space-y-1 overflow-hidden">
                {visibleEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEventClick?.(ev);
                    }}
                    className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium transition hover:opacity-85 ${
                      ev.colorClass || 'bg-[#714b67]/12 text-[#714b67]'
                    }`}
                  >
                    {ev.title}
                  </button>
                ))}
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedDay({
                        key,
                        label: cell.date.toLocaleDateString('vi-VN'),
                        items: dayEvents,
                      });
                    }}
                    className="block w-full rounded px-1.5 py-0.5 text-left text-[11px] font-semibold text-[#714b67] hover:bg-[#714b67]/10"
                  >
                    +{hiddenCount} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Day Events Modal */}
      {expandedDay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setExpandedDay(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-sm font-bold text-slate-900">
                Sự kiện ngày {expandedDay.label} ({expandedDay.items.length})
              </h4>
              <button
                type="button"
                onClick={() => setExpandedDay(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {expandedDay.items.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  Không có sự kiện nào trong ngày này.
                </p>
              ) : (
                expandedDay.items.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      onEventClick?.(ev);
                      setExpandedDay(null);
                    }}
                    className={`block w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium ${
                      ev.colorClass || 'bg-[#714b67]/12 text-[#714b67]'
                    }`}
                  >
                    {ev.title}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
