'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CreatePosOrderInput,
  PartnerDto,
  PosConfigDto,
  PosFloorDto,
  PosOrderDto,
  PosPaymentMethodDto,
  PosSessionDto,
  ProductCategoryDto,
  ProductTemplateDto,
} from '@erp/shared';
import {
  ChefHat,
  CreditCard,
  LogOut,
  Printer,
  Search,
  Store,
  Trash2,
  UtensilsCrossed,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';
import {
  enqueueOfflineOrder,
  listOfflineOrders,
  removeOfflineOrder,
} from '@/lib/pos-offline-db';

interface CartLine {
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  discountPercent: number;
  taxRate: number;
  note: string;
}

function formatVnd(v: number): string {
  return `${Math.round(v).toLocaleString('vi-VN')} ₫`;
}

export default function PosPage() {
  const [configs, setConfigs] = useState<PosConfigDto[]>([]);
  const [sessions, setSessions] = useState<PosSessionDto[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PosPaymentMethodDto[]>([]);
  const [products, setProducts] = useState<ProductTemplateDto[]>([]);
  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [floors, setFloors] = useState<PosFloorDto[]>([]);

  const [activeConfig, setActiveConfig] = useState<PosConfigDto | null>(null);
  const [activeSession, setActiveSession] = useState<PosSessionDto | null>(null);
  const [openingCash, setOpeningCash] = useState('1000000');

  // Terminal state
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [partnerId, setPartnerId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedLineIdx, setSelectedLineIdx] = useState<number | null>(null);
  const [numpadMode, setNumpadMode] = useState<'qty' | 'disc' | 'price'>('qty');
  const [numpadBuffer, setNumpadBuffer] = useState('');

  // Payment & Modals
  const [payOpen, setPayOpen] = useState(false);
  const [paymentSplits, setPaymentSplits] = useState<
    Array<{ paymentMethodId: string; amount: string }>
  >([]);
  const [sendToKitchen, setSendToKitchen] = useState(true);
  const [receiptOrder, setReceiptOrder] = useState<PosOrderDto | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closingCash, setClosingCash] = useState('0');
  const [closedSummary, setClosedSummary] = useState<PosSessionDto | null>(null);

  // Offline queue state
  const [offlineCount, setOfflineCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadBase = useCallback(async () => {
    try {
      const [cfg, sess, pm, prod, cat, part] = await Promise.all([
        apiFetch<PosConfigDto[]>('/pos/configs'),
        apiFetch<PosSessionDto[]>('/pos/sessions'),
        apiFetch<PosPaymentMethodDto[]>('/pos/payment-methods'),
        apiFetch<ProductTemplateDto[]>('/products'),
        apiFetch<ProductCategoryDto[]>('/products/categories'),
        apiFetch<PartnerDto[]>('/contacts').catch(() => []),
      ]);
      setConfigs(cfg);
      setSessions(sess);
      setPaymentMethods(pm);
      setProducts(prod);
      setCategories(cat);
      setPartners(part);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được dữ liệu POS.');
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    const pending = await listOfflineOrders();
    setOfflineCount(pending.length);
    if (pending.length === 0) return;
    for (const item of pending) {
      try {
        await apiFetch<PosOrderDto>('/pos/orders', {
          method: 'POST',
          body: JSON.stringify(item.payload),
        });
        await removeOfflineOrder(item.clientOrderRef);
      } catch {
        break;
      }
    }
    const remaining = await listOfflineOrders();
    setOfflineCount(remaining.length);
  }, []);

  useEffect(() => {
    void loadBase();
    void syncOfflineQueue();
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const onOnline = () => {
        setIsOnline(true);
        void syncOfflineQueue();
      };
      const onOffline = () => setIsOnline(false);
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }
  }, [loadBase, syncOfflineQueue]);

  const enterSession = async (cfg: PosConfigDto, session: PosSessionDto) => {
    setActiveConfig(cfg);
    setActiveSession(session);
    setSendToKitchen(cfg.mode === 'restaurant');
    if (cfg.mode === 'restaurant') {
      const fl = await apiFetch<PosFloorDto[]>(`/pos/configs/${cfg.id}/floors`).catch(
        () => [],
      );
      setFloors(fl);
    } else {
      setFloors([]);
    }
  };

  const handleOpenSession = async (cfg: PosConfigDto) => {
    setBusy(true);
    setError(null);
    try {
      const existingOpen = sessions.find(
        (s) => s.configId === cfg.id && s.state === 'open',
      );
      if (existingOpen) {
        await enterSession(cfg, existingOpen);
        return;
      }
      const created = await apiFetch<PosSessionDto>('/pos/sessions/open', {
        method: 'POST',
        body: JSON.stringify({
          configId: cfg.id,
          openingCash: Number(openingCash || 0),
        }),
      });
      await enterSession(cfg, created);
      await loadBase();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể mở ca POS.');
    } finally {
      setBusy(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCat !== 'ALL' && p.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCat]);

  const addToCart = (prod: ProductTemplateDto) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.productId === prod.id);
      if (idx >= 0) {
        setSelectedLineIdx(idx);
        return prev.map((x, i) =>
          i === idx ? { ...x, quantity: x.quantity + 1 } : x,
        );
      }
      const next = [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          unitPrice: prod.listPrice,
          quantity: 1,
          discountPercent: 0,
          taxRate: 10,
          note: '',
        },
      ];
      setSelectedLineIdx(next.length - 1);
      return next;
    });
    setNumpadBuffer('');
  };

  const applyNumpad = (key: string) => {
    if (selectedLineIdx === null || !cart[selectedLineIdx]) return;
    let nextBuf = numpadBuffer;
    if (key === 'C') nextBuf = '';
    else if (key === '⌫') nextBuf = nextBuf.slice(0, -1);
    else nextBuf = `${nextBuf}${key}`;
    setNumpadBuffer(nextBuf);
    const val = Number(nextBuf || 0);
    setCart((prev) =>
      prev.map((l, idx) => {
        if (idx !== selectedLineIdx) return l;
        if (numpadMode === 'qty') return { ...l, quantity: Math.max(1, val) };
        if (numpadMode === 'disc')
          return { ...l, discountPercent: Math.min(100, Math.max(0, val)) };
        return { ...l, unitPrice: Math.max(0, val) };
      }),
    );
  };

  const cartTotals = useMemo(() => {
    let untaxed = 0;
    let tax = 0;
    for (const l of cart) {
      const sub = Math.round(
        l.quantity * l.unitPrice * (1 - l.discountPercent / 100),
      );
      const t = Math.round((sub * l.taxRate) / 100);
      untaxed += sub;
      tax += t;
    }
    return { untaxed, tax, total: untaxed + tax };
  }, [cart]);

  const openPaymentModal = () => {
    if (cart.length === 0) return;
    setPaymentSplits([
      {
        paymentMethodId: paymentMethods[0]?.id ?? '',
        amount: String(cartTotals.total),
      },
    ]);
    setPayOpen(true);
  };

  const totalPaid = paymentSplits.reduce(
    (s, p) => s + Number(p.amount || 0),
    0,
  );
  const changeAmount = Math.max(0, totalPaid - cartTotals.total);

  const handleCompletePayment = async () => {
    if (!activeSession) return;
    if (totalPaid < cartTotals.total) {
      setError('Số tiền khách đưa chưa đủ tổng hóa đơn.');
      return;
    }
    setBusy(true);
    setError(null);
    const clientOrderRef = `POS-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload: CreatePosOrderInput = {
      sessionId: activeSession.id,
      partnerId: partnerId || null,
      tableId: selectedTableId,
      clientOrderRef,
      sendToKitchen: activeConfig?.mode === 'restaurant' && sendToKitchen,
      lines: cart.map((l) => ({
        productId: l.productId,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        taxRate: l.taxRate,
        note: l.note || null,
      })),
      payments: paymentSplits
        .filter((p) => Number(p.amount) > 0 && p.paymentMethodId)
        .map((p) => ({
          paymentMethodId: p.paymentMethodId,
          amount: Number(p.amount),
        })),
    };

    try {
      const order = await apiFetch<PosOrderDto>('/pos/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReceiptOrder(order);
      setCart([]);
      setSelectedLineIdx(null);
      setPayOpen(false);
    } catch (err) {
      if (!navigator.onLine || !(err instanceof ApiError)) {
        await enqueueOfflineOrder({
          clientOrderRef,
          payload,
          createdAt: new Date().toISOString(),
        });
        const pending = await listOfflineOrders();
        setOfflineCount(pending.length);
        setCart([]);
        setPayOpen(false);
        setError('Mất kết nối — đơn đã lưu vào hàng đợi Offline IndexedDB.');
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCloseSession = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      const closed = await apiFetch<PosSessionDto>(
        `/pos/sessions/${activeSession.id}/close`,
        {
          method: 'POST',
          body: JSON.stringify({ closingCash: Number(closingCash || 0) }),
        },
      );
      setClosedSummary(closed);
      setCloseOpen(false);
      setActiveSession(null);
      setActiveConfig(null);
      await loadBase();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đóng ca thất bại.');
    } finally {
      setBusy(false);
    }
  };

  // ---- Screen 1: Select POS Config & Open Session ----
  if (!activeSession || !activeConfig) {
    return (
      <ProtectedShell>
        <div className="mx-auto max-w-5xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Điểm bán hàng (Point of Sale)
              </h1>
              <p className="text-xs text-slate-500">
                Chọn quầy bán lẻ (Shop) hoặc Nhà hàng (Restaurant) để mở ca
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600">Tiền mặt đầu ca:</label>
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="w-32 rounded border border-slate-300 px-2.5 py-1 text-xs"
              />
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {closedSummary && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <div className="font-bold">
                Đã đóng ca {closedSummary.code} thành công!
              </div>
              <div className="mt-1 flex flex-wrap gap-4">
                <span>Tổng bán: {formatVnd(closedSummary.totalSales)}</span>
                <span>Quỹ dự kiến: {formatVnd(closedSummary.expectedCash)}</span>
                <span>
                  Thực kiểm: {formatVnd(closedSummary.closingCash ?? 0)}
                </span>
                <span>
                  Chênh lệch: {formatVnd(closedSummary.cashDifference ?? 0)}
                </span>
              </div>
            </div>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {configs.map((cfg) => {
              const openSess = sessions.find(
                (s) => s.configId === cfg.id && s.state === 'open',
              );
              return (
                <div
                  key={cfg.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
                        {cfg.mode === 'restaurant' ? (
                          <UtensilsCrossed className="h-5 w-5 text-[#714b67]" />
                        ) : (
                          <Store className="h-5 w-5 text-[#714b67]" />
                        )}
                        {cfg.name}
                      </span>
                      <span className="rounded-full bg-[#714b67]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#714b67]">
                        {cfg.mode}
                      </span>
                    </div>
                    {openSess && (
                      <p className="mt-2 text-xs text-emerald-700">
                        Ca đang mở: <strong>{openSess.code}</strong> ·{' '}
                        {openSess.orderCount} đơn ({formatVnd(openSess.totalSales)})
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOpenSession(cfg)}
                      className="rounded-md bg-[#714b67] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
                    >
                      {openSess ? 'Tiếp tục bán hàng' : 'Mở ca bán hàng'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </ProtectedShell>
    );
  }

  // ---- Screen 2: Fullscreen POS Terminal ----
  return (
    <div className="flex h-screen flex-col bg-slate-100">
      {/* POS Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between bg-[#714b67] px-4 text-white">
        <div className="flex items-center gap-3">
          <span className="font-bold">{activeConfig.name}</span>
          <span className="rounded bg-white/15 px-2 py-0.5 text-xs">
            Ca: {activeSession.code}
          </span>
          {selectedTableId && (
            <span className="rounded bg-emerald-500 px-2 py-0.5 text-xs font-semibold">
              Bàn:{' '}
              {floors
                .flatMap((f) => f.tables)
                .find((t) => t.id === selectedTableId)?.name}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-1">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-300" />
            )}
            {offlineCount > 0 ? `Offline: ${offlineCount}` : 'Online'}
          </span>
          {activeConfig.mode === 'restaurant' && (
            <a
              href="/pos/kitchen"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 hover:bg-white/25"
            >
              <ChefHat className="h-3.5 w-3.5" /> Màn hình bếp
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setClosingCash(String(activeSession.expectedCash));
              setCloseOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 font-semibold hover:bg-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" /> Đóng ca
          </button>
        </div>
      </header>

      {error && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Left: Cart & Numpad */}
        <div className="flex w-96 shrink-0 flex-col border-r border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-2.5">
            <select
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">Khách lẻ (Walk-in)</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {cart.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-400">
                Chọn sản phẩm bên phải để thêm vào giỏ hàng
              </p>
            ) : (
              <ul className="space-y-1.5">
                {cart.map((l, idx) => {
                  const sub = Math.round(
                    l.quantity * l.unitPrice * (1 - l.discountPercent / 100),
                  );
                  const isSel = idx === selectedLineIdx;
                  return (
                    <li
                      key={`${l.productId}-${idx}`}
                      onClick={() => {
                        setSelectedLineIdx(idx);
                        setNumpadBuffer('');
                      }}
                      className={`cursor-pointer rounded-lg border p-2.5 text-xs ${
                        isSel
                          ? 'border-[#714b67] bg-[#714b67]/5'
                          : 'border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span className="truncate">{l.name}</span>
                        <div className="flex items-center gap-2">
                          <span>{formatVnd(sub)}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCart((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {l.quantity} x {formatVnd(l.unitPrice)}
                        {l.discountPercent > 0 && ` (-${l.discountPercent}%)`}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Totals */}
          <div className="border-t border-slate-200 bg-slate-50 p-3 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Tạm tính:</span>
              <span>{formatVnd(cartTotals.untaxed)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>VAT:</span>
              <span>{formatVnd(cartTotals.tax)}</span>
            </div>
            <div className="mt-1 flex justify-between text-base font-bold text-[#714b67]">
              <span>Tổng cộng:</span>
              <span>{formatVnd(cartTotals.total)}</span>
            </div>
          </div>

          {/* Virtual Numpad */}
          <div className="grid grid-cols-4 gap-1 border-t border-slate-200 p-2 text-xs">
            {['1', '2', '3'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => applyNumpad(k)}
                className="rounded border border-slate-200 py-2.5 font-semibold hover:bg-slate-100"
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setNumpadMode('qty');
                setNumpadBuffer('');
              }}
              className={`rounded py-2.5 font-semibold ${
                numpadMode === 'qty'
                  ? 'bg-[#714b67] text-white'
                  : 'border border-slate-200'
              }`}
            >
              SL
            </button>
            {['4', '5', '6'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => applyNumpad(k)}
                className="rounded border border-slate-200 py-2.5 font-semibold hover:bg-slate-100"
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setNumpadMode('disc');
                setNumpadBuffer('');
              }}
              className={`rounded py-2.5 font-semibold ${
                numpadMode === 'disc'
                  ? 'bg-[#714b67] text-white'
                  : 'border border-slate-200'
              }`}
            >
              CK%
            </button>
            {['7', '8', '9'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => applyNumpad(k)}
                className="rounded border border-slate-200 py-2.5 font-semibold hover:bg-slate-100"
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setNumpadMode('price');
                setNumpadBuffer('');
              }}
              className={`rounded py-2.5 font-semibold ${
                numpadMode === 'price'
                  ? 'bg-[#714b67] text-white'
                  : 'border border-slate-200'
              }`}
            >
              Giá
            </button>
            <button
              type="button"
              onClick={() => applyNumpad('C')}
              className="rounded border border-slate-200 py-2.5 font-semibold text-rose-600 hover:bg-rose-50"
            >
              C
            </button>
            <button
              type="button"
              onClick={() => applyNumpad('0')}
              className="rounded border border-slate-200 py-2.5 font-semibold hover:bg-slate-100"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => applyNumpad('⌫')}
              className="rounded border border-slate-200 py-2.5 font-semibold hover:bg-slate-100"
            >
              ⌫
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={openPaymentModal}
              className="flex items-center justify-center gap-1 rounded bg-emerald-600 py-2.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              <CreditCard className="h-4 w-4" /> Thu
            </button>
          </div>
        </div>

        {/* Right: Floors (Restaurant) + Product Grid */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {activeConfig.mode === 'restaurant' && floors.length > 0 && (
            <div className="border-b border-slate-200 bg-white px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Sơ đồ bàn:
                </span>
                {floors.flatMap((f) =>
                  f.tables.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSelectedTableId(selectedTableId === t.id ? null : t.id)
                      }
                      className={`rounded-md border px-3 py-1 text-xs font-semibold transition ${
                        selectedTableId === t.id
                          ? 'border-[#714b67] bg-[#714b67] text-white'
                          : t.status === 'occupied'
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {t.name} ({t.seats} ghế)
                    </button>
                  )),
                )}
              </div>
            </div>
          )}

          {/* Category + Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCat('ALL')}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  selectedCat === 'ALL'
                    ? 'bg-[#714b67] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Tất cả
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCat(c.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    selectedCat === c.id
                      ? 'bg-[#714b67] text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên / SKU / Mã vạch..."
                className="w-56 rounded-md border border-slate-300 py-1 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          {/* Product Grid */}
          <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addToCart(p)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-[#714b67] hover:shadow-sm"
              >
                <div className="text-sm font-semibold text-slate-900">
                  {p.name}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    {p.sku || p.productType}
                  </span>
                  <span className="text-xs font-bold text-[#714b67]">
                    {formatVnd(p.listPrice)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {payOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Thanh toán ({formatVnd(cartTotals.total)})
            </h3>
            <div className="mt-3 space-y-2">
              {paymentSplits.map((sp, idx) => (
                <div key={idx} className="flex gap-2">
                  <select
                    value={sp.paymentMethodId}
                    onChange={(e) =>
                      setPaymentSplits((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, paymentMethodId: e.target.value }
                            : x,
                        ),
                      )
                    }
                    className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {paymentMethods.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={sp.amount}
                    onChange={(e) =>
                      setPaymentSplits((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, amount: e.target.value } : x,
                        ),
                      )
                    }
                    className="w-32 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setPaymentSplits((prev) => [
                    ...prev,
                    {
                      paymentMethodId:
                        paymentMethods[1]?.id || paymentMethods[0]?.id || '',
                      amount: '0',
                    },
                  ])
                }
                className="text-xs font-semibold text-[#714b67] hover:underline"
              >
                + Chia thêm phương thức thanh toán
              </button>
            </div>

            {activeConfig.mode === 'restaurant' && (
              <label className="mt-3 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={sendToKitchen}
                  onChange={(e) => setSendToKitchen(e.target.checked)}
                />
                Gửi lệnh món realtime xuống màn hình bếp
              </label>
            )}

            <div className="mt-4 space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
              <div className="flex justify-between">
                <span>Khách đưa:</span>
                <strong>{formatVnd(totalPaid)}</strong>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Tiền thối lại:</span>
                <strong>{formatVnd(changeAmount)}</strong>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCompletePayment()}
                className="rounded bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {busy ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Print Modal */}
      {receiptOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xs rounded-xl bg-white p-5 font-mono text-xs shadow-xl">
            <div className="border-b border-dashed border-slate-300 pb-3 text-center">
              <div className="text-sm font-bold">{activeConfig.name}</div>
              <div>HÓA ĐƠN BÁN LẺ</div>
              <div>Mã: {receiptOrder.code}</div>
            </div>
            <div className="space-y-1 py-3">
              <div className="flex justify-between">
                <span>Tổng tiền:</span>
                <strong>{formatVnd(receiptOrder.amountTotal)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Đã thanh toán:</span>
                <span>{formatVnd(receiptOrder.amountPaid)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tiền thối:</span>
                <span>{formatVnd(receiptOrder.amountReturn)}</span>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded bg-[#714b67] px-3 py-1.5 text-white"
              >
                <Printer className="h-3.5 w-3.5" /> In bill
              </button>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="rounded border border-slate-300 px-3 py-1.5"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Session Modal */}
      {closeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">
              Đóng ca bán hàng ({activeSession.code})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-600">
                  Tiền mặt thực kiểm cuối ca (₫)
                </label>
                <input
                  type="number"
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseOpen(false)}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCloseSession()}
                className="rounded bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Xác nhận đóng ca
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
