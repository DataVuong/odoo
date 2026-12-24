'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HealthCheckResponse, HealthCheckServiceStatus } from '@erp/shared';
import { CheckCircle2, Database, RefreshCw, Server, XCircle } from 'lucide-react';

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

function ServiceRow({
  label,
  service,
  icon,
}: {
  label: string;
  service: HealthCheckServiceStatus;
  icon: React.ReactNode;
}) {
  const isUp = service.status === 'up';
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="text-slate-600">{icon}</div>
        <div>
          <p className="text-sm font-medium text-slate-900">{label}</p>
          {service.error ? (
            <p className="text-xs text-red-600">{service.error}</p>
          ) : service.latencyMs !== undefined ? (
            <p className="text-xs text-slate-500">{service.latencyMs} ms</p>
          ) : null}
        </div>
      </div>
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
          isUp
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-red-50 text-red-700'
        }`}
      >
        {isUp ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <XCircle className="h-3.5 w-3.5" />
        )}
        {isUp ? 'Connected' : 'Disconnected'}
      </span>
    </div>
  );
}

export function HealthStatusCard() {
  const [data, setData] = useState<HealthCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json: HealthCheckResponse = await res.json();
      setData(json);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Không thể kết nối Backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  return (
    <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Trạng thái kết nối hệ thống
          </h2>
          <p className="text-xs text-slate-500">
            Endpoint: <code>{API_URL}/health</code>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchHealth()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5e3d56] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Kiểm tra lại
        </button>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Không thể kết nối Backend API: {error}
        </div>
      ) : data ? (
        <div className="space-y-3">
          <ServiceRow
            label="NestJS Backend API"
            service={data.services.backend}
            icon={<Server className="h-4 w-4" />}
          />
          <ServiceRow
            label="PostgreSQL 16 (Prisma)"
            service={data.services.postgres}
            icon={<Database className="h-4 w-4" />}
          />
          <ServiceRow
            label="Redis 7 (ioredis / BullMQ)"
            service={data.services.redis}
            icon={<Database className="h-4 w-4" />}
          />
          <p className="pt-2 text-right text-xs text-slate-400">
            Cập nhật lúc: {new Date(data.timestamp).toLocaleString('vi-VN')}
          </p>
        </div>
      ) : (
        <p className="text-sm text-slate-500">Đang kiểm tra kết nối...</p>
      )}
    </div>
  );
}
