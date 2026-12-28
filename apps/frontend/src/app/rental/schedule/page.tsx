'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, X } from 'lucide-react';
import type { PartnerDto } from '@erp/shared';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { CalendarView, type CalendarEventItem } from '@/components/views';
import { apiFetch } from '@/lib/api-client';

interface ScheduleItem {
  lineId: string;
  orderId: string;
  orderCode: string;
  orderState: string;
  partnerId: string;
  productId: string;
  description: string;
  quantity: number;
  startDate: string;
  endDate: string;
}

const STATE_COLOR: Record<string, string> = {
  confirmed: 'bg-sky-100 text-sky-800',
  picked_up: 'bg-amber-100 text-amber-800',
  returned: 'bg-emerald-100 text-emerald-800',
};

const STATE_LABEL: Record<string, string> = {
  confirmed: 'Đã xác nhận',
  picked_up: 'Đang cho thuê',
  returned: 'Đã thu hồi',
};

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function RentalSchedulePage() {
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [contacts, setContacts] = useState<PartnerDto[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<ScheduleItem | null>(
    null,
  );

  useEffect(() => {
    void Promise.all([
      apiFetch<ScheduleItem[]>('/rental/schedule').catch(() => []),
      apiFetch<PartnerDto[]>('/contacts').catch(() => []),
    ]).then(([sched, conts]) => {
      setSchedule(sched);
      setContacts(conts);
    });
  }, []);

  const partnerMap = useMemo(
    () => new Map(contacts.map((c) => [c.id, c.name])),
    [contacts],
  );

  const { events, byEventId } = useMemo(() => {
    const list: CalendarEventItem[] = [];
    const map = new Map<string, ScheduleItem>();

    for (const item of schedule) {
      const start = new Date(item.startDate);
      const end = new Date(item.endDate);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;

      const cursor = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
      );
      const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      let safety = 0;

      while (cursor <= endDay && safety < 60) {
        const key = toDateKey(cursor);
        const evId = `${item.lineId}_${key}`;
        list.push({
          id: evId,
          title: `${item.orderCode}: ${item.description} (x${item.quantity})`,
          date: key,
          colorClass:
            STATE_COLOR[item.orderState] || 'bg-[#714b67]/12 text-[#714b67]',
        });
        map.set(evId, item);
        cursor.setDate(cursor.getDate() + 1);
        safety += 1;
      }
    }

    return { events: list, byEventId: map };
  }, [schedule]);

  return (
    <ProtectedShell>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/rental"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Danh sách đơn thuê
          </Link>
          <h1 className="text-sm font-bold text-slate-900">
            Lịch cho thuê thiết bị ({schedule.length} lượt đặt)
          </h1>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Đã xác nhận
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Đang cho
            thuê
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Đã thu
            hồi
          </span>
        </div>
      </div>

      <CalendarView
        events={events}
        onEventClick={(ev) => {
          const item = byEventId.get(ev.id);
          if (item) setSelectedBooking(item);
        }}
      />

      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">
                {selectedBooking.orderCode} — {selectedBooking.description}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <div>
                <span className="font-semibold text-slate-500">Khách hàng:</span>{' '}
                {partnerMap.get(selectedBooking.partnerId) ||
                  selectedBooking.partnerId}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Số lượng:</span>{' '}
                {selectedBooking.quantity}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Trạng thái:</span>{' '}
                {STATE_LABEL[selectedBooking.orderState] ||
                  selectedBooking.orderState}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Bắt đầu:</span>{' '}
                {new Date(selectedBooking.startDate).toLocaleString('vi-VN')}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Kết thúc:</span>{' '}
                {new Date(selectedBooking.endDate).toLocaleString('vi-VN')}
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Link
                href="/rental"
                className="rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
              >
                Mở đơn cho thuê
              </Link>
            </div>
          </div>
        </div>
      )}
    </ProtectedShell>
  );
}
