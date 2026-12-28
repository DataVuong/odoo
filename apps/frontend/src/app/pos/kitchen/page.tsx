'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { ChefHat, CheckCircle2, Clock } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';

interface KitchenOrderView {
  id: string;
  code: string;
  tableName?: string | null;
  kitchenStatus: 'pending' | 'preparing' | 'ready' | 'served';
  lines: Array<{ name: string; quantity: number; note?: string | null }>;
  createdAt: string;
}

const API_ORIGIN = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/api\/v1\/?$/, '');

export default function PosKitchenPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<KitchenOrderView[]>([]);
  const [connected, setConnected] = useState(false);

  const loadOrders = useCallback(async () => {
    const data = await apiFetch<KitchenOrderView[]>(
      '/pos/orders?kitchenOnly=true',
    ).catch(() => []);
    setOrders(data);
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!user?.activeCompanyId) return;
    const socket = io(`${API_ORIGIN}/pos-kitchen`, {
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('kitchen.join', { companyId: user.activeCompanyId });
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on(
      'kitchen.order.new',
      (payload: {
        orderId: string;
        code: string;
        tableName?: string | null;
        kitchenStatus: KitchenOrderView['kitchenStatus'];
        lines: KitchenOrderView['lines'];
        createdAt: string;
      }) => {
        setOrders((prev) => [
          {
            id: payload.orderId,
            code: payload.code,
            tableName: payload.tableName,
            kitchenStatus: payload.kitchenStatus,
            lines: payload.lines,
            createdAt: payload.createdAt,
          },
          ...prev.filter((o) => o.id !== payload.orderId),
        ]);
      },
    );

    socket.on(
      'kitchen.order.status',
      (payload: {
        orderId: string;
        kitchenStatus: KitchenOrderView['kitchenStatus'];
      }) => {
        setOrders((prev) =>
          payload.kitchenStatus === 'served'
            ? prev.filter((o) => o.id !== payload.orderId)
            : prev.map((o) =>
                o.id === payload.orderId
                  ? { ...o, kitchenStatus: payload.kitchenStatus }
                  : o,
              ),
        );
      },
    );

    return () => {
      socket.disconnect();
    };
  }, [user?.activeCompanyId]);

  const updateStatus = async (
    orderId: string,
    kitchenStatus: KitchenOrderView['kitchenStatus'],
  ) => {
    await apiFetch(`/pos/orders/${orderId}/kitchen-status`, {
      method: 'PATCH',
      body: JSON.stringify({ kitchenStatus }),
    });
    setOrders((prev) =>
      kitchenStatus === 'served'
        ? prev.filter((o) => o.id !== orderId)
        : prev.map((o) => (o.id === orderId ? { ...o, kitchenStatus } : o)),
    );
  };

  return (
    <ProtectedShell>
      <div className="p-4 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ChefHat className="h-6 w-6 text-[#714b67]" />
            <h1 className="text-lg font-bold text-slate-900">
              Màn hình Bếp (Kitchen Display — Realtime)
            </h1>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              connected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {connected ? 'WebSocket Connected' : 'Connecting...'}
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Hiện chưa có đơn món nào đang chờ bếp.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <span className="font-mono text-sm font-bold text-[#714b67]">
                        {ord.code}
                      </span>
                      {ord.tableName && (
                        <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          {ord.tableName}
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {new Date(ord.createdAt).toLocaleTimeString('vi-VN')}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {ord.lines.map((l, idx) => (
                      <li key={idx} className="flex justify-between">
                        <span className="font-medium text-slate-800">
                          {l.quantity}x {l.name}
                        </span>
                        {l.note && (
                          <span className="italic text-slate-500">{l.note}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex gap-2 pt-3 border-t border-slate-100">
                  {ord.kitchenStatus === 'pending' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(ord.id, 'preparing')}
                      className="flex-1 rounded bg-amber-500 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                    >
                      Bắt đầu nấu
                    </button>
                  )}
                  {ord.kitchenStatus === 'preparing' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(ord.id, 'ready')}
                      className="flex-1 rounded bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Xong món
                    </button>
                  )}
                  {ord.kitchenStatus === 'ready' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(ord.id, 'served')}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-[#714b67] py-1.5 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Đã phục vụ
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
