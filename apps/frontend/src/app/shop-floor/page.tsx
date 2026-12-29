'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { MrpWorkcenterDto, MrpWorkorderDto } from '@erp/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

function formatTimer(wo: MrpWorkorderDto, nowMs: number): string {
  let totalSec = Math.round(wo.durationActualMin * 60);
  if (wo.state === 'in_progress' && wo.startedAt) {
    const elapsed = Math.max(
      0,
      Math.floor((nowMs - new Date(wo.startedAt).getTime()) / 1000),
    );
    totalSec += elapsed;
  }
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function ShopFloorPage() {
  const [workcenters, setWorkcenters] = useState<MrpWorkcenterDto[]>([]);
  const [workorders, setWorkorders] = useState<MrpWorkorderDto[]>([]);
  const [activeWcId, setActiveWcId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Per-card produced / scrap inputs
  const [qtyInputs, setQtyInputs] = useState<
    Record<string, { produced: number; scrap: number }>
  >({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        activeWcId && activeWcId !== 'ALL'
          ? `?workcenterId=${activeWcId}`
          : '';
      const [wcList, woList] = await Promise.all([
        apiFetch<MrpWorkcenterDto[]>('/manufacturing/workcenters').catch(
          () => [],
        ),
        apiFetch<MrpWorkorderDto[]>(`/shop-floor/workorders${qs}`),
      ]);
      setWorkcenters(wcList);
      setWorkorders(woList);
      setQtyInputs((prev) => {
        const next = { ...prev };
        for (const wo of woList) {
          if (!next[wo.id]) {
            next[wo.id] = {
              produced: wo.qtyToProduce ?? 1,
              scrap: wo.qtyScrap ?? 0,
            };
          }
        }
        return next;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Không tải được thẻ công việc xưởng.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeWcId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleAction = async (
    wo: MrpWorkorderDto,
    action: 'start' | 'pause' | 'complete',
  ) => {
    setBusyId(wo.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const input = qtyInputs[wo.id] || {
        produced: wo.qtyToProduce ?? 1,
        scrap: 0,
      };
      await apiFetch(`/shop-floor/workorders/${wo.id}/${action}`, {
        method: 'POST',
        body:
          action === 'complete'
            ? JSON.stringify({
                qtyProduced: Number(input.produced),
                qtyScrap: Number(input.scrap) || 0,
              })
            : undefined,
      });
      await loadAll();
      setNoticeMsg(
        action === 'start'
          ? `Đã bắt đầu bấm giờ công đoạn "${wo.name}".`
          : action === 'pause'
            ? `Đã tạm dừng công đoạn "${wo.name}".`
            : `Đã hoàn thành công đoạn "${wo.name}" (Thành phẩm: ${input.produced}, Phế phẩm: ${input.scrap}).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Thao tác xưởng thất bại.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = useMemo(
    () => workorders.filter((w) => w.state !== 'done').length,
    [workorders],
  );

  return (
    <ProtectedShell>
      <div className="min-h-[calc(100vh-48px)] bg-[#1f1b24] text-white">
        {/* Top Shop Floor Tablet Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#2a2232] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#714b67]">
              <Wrench className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">
                Shop Floor — Điều hành xưởng cảm ứng
              </h1>
              <p className="text-xs text-white/60">
                {activeCount} công đoạn đang mở · Bấm giờ thực tế & ghi nhận sản
                lượng
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveWcId('ALL')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeWcId === 'ALL'
                  ? 'bg-[#714b67] text-white shadow'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              Tất cả trạm
            </button>
            {workcenters.map((wc) => (
              <button
                key={wc.id}
                type="button"
                onClick={() => setActiveWcId(wc.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeWcId === wc.id
                    ? 'bg-[#714b67] text-white shadow'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {wc.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Làm mới
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="w-full border-b border-rose-500/40 bg-rose-950/90 px-4 py-2.5 text-xs font-medium text-rose-200 sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}
        {noticeMsg && (
          <div className="w-full border-b border-emerald-500/40 bg-emerald-950/90 px-4 py-2.5 text-xs font-medium text-emerald-200 sm:px-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{noticeMsg}</span>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6">
          {loading ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-10 text-center text-sm text-white/70">
              Đang tải thẻ công việc xưởng...
            </div>
          ) : workorders.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-10 text-center text-sm text-white/70">
              Chưa có công đoạn nào ở trạm làm việc này. Hãy xác nhận Lệnh sản
              xuất (MO) trong phân hệ Manufacturing.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {workorders.map((wo) => {
                const isRunning = wo.state === 'in_progress';
                const isDone = wo.state === 'done';
                const inp = qtyInputs[wo.id] || {
                  produced: wo.qtyToProduce ?? 1,
                  scrap: 0,
                };
                return (
                  <div
                    key={wo.id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 shadow-lg transition ${
                      isRunning
                        ? 'border-amber-400/70 bg-[#31263d]'
                        : isDone
                          ? 'border-emerald-500/30 bg-white/5 opacity-80'
                          : 'border-white/15 bg-[#2a2232]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-purple-300">
                            {wo.productionCode} · {wo.workcenterName}
                          </div>
                          <h2 className="mt-1 text-lg font-bold text-white">
                            {wo.name}
                          </h2>
                          <div className="text-xs text-white/70">
                            Thành phẩm: {wo.productName || '—'}
                          </div>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-base font-bold ${
                            isRunning
                              ? 'bg-amber-500/20 text-amber-300'
                              : isDone
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-white/10 text-white/80'
                          }`}
                        >
                          <Clock className="h-4 w-4" />
                          {formatTimer(wo, nowMs)}
                        </div>
                      </div>

                      {wo.instructions && (
                        <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3 text-xs leading-relaxed text-white/80">
                          <div className="mb-1 font-semibold text-purple-200">
                            Hướng dẫn thao tác:
                          </div>
                          {wo.instructions}
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between text-xs text-white/60">
                        <span>Định mức: {wo.durationExpectedMin} phút</span>
                        <span>SL mục tiêu: {wo.qtyToProduce ?? 1}</span>
                      </div>
                    </div>

                    {isDone ? (
                      <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-300">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" /> Đã hoàn thành
                        </span>
                        <span>
                          Đạt: {wo.qtyProduced} · Phế: {wo.qtyScrap}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3 border-t border-white/10 pt-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-white/60">
                              SL thành phẩm đạt
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={inp.produced}
                              onChange={(e) =>
                                setQtyInputs((prev) => ({
                                  ...prev,
                                  [wo.id]: {
                                    ...inp,
                                    produced: Number(e.target.value),
                                  },
                                }))
                              }
                              className="w-full rounded-lg border border-white/20 bg-black/30 px-2.5 py-1.5 text-sm font-semibold text-white"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-white/60">
                              SL phế phẩm (Scrap)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={inp.scrap}
                              onChange={(e) =>
                                setQtyInputs((prev) => ({
                                  ...prev,
                                  [wo.id]: {
                                    ...inp,
                                    scrap: Number(e.target.value),
                                  },
                                }))
                              }
                              className="w-full rounded-lg border border-white/20 bg-black/30 px-2.5 py-1.5 text-sm font-semibold text-rose-300"
                            />
                          </div>
                        </div>

                        <div className="flex gap-2">
                          {!isRunning ? (
                            <button
                              type="button"
                              disabled={busyId === wo.id}
                              onClick={() => void handleAction(wo, 'start')}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                            >
                              <Play className="h-4 w-4" /> Bắt đầu
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === wo.id}
                              onClick={() => void handleAction(wo, 'pause')}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                            >
                              <Pause className="h-4 w-4" /> Tạm dừng
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === wo.id}
                            onClick={() => void handleAction(wo, 'complete')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" /> Hoàn thành
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ProtectedShell>
  );
}
