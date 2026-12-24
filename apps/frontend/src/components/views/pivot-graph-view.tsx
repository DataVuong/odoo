'use client';

import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface PivotGraphRow {
  label: string;
  value: number;
  count?: number;
}

export interface PivotGraphViewProps {
  mode: 'pivot' | 'graph';
  title?: string;
  valueLabel?: string;
  data: PivotGraphRow[];
}

const CHART_COLORS = [
  '#714b67',
  '#0284c7',
  '#059669',
  '#d97706',
  '#e11d48',
  '#4f46e5',
  '#0d9488',
  '#9333ea',
  '#ea580c',
];

export function PivotGraphView({
  mode,
  title = 'Phân tích tổng hợp',
  valueLabel = 'Giá trị',
  data,
}: PivotGraphViewProps) {
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');
  const totalValue = data.reduce((sum, d) => sum + d.value, 0);
  const totalCount = data.reduce((sum, d) => sum + (d.count ?? 0), 0);
  const showSeparateCount = data.some(
    (d) => d.count !== undefined && d.count !== d.value,
  );
  const maxRow = data.reduce<PivotGraphRow | null>(
    (best, row) => (!best || row.value > best.value ? row : best),
    null,
  );
  const avgValue = data.length > 0 ? totalValue / data.length : 0;

  if (mode === 'pivot') {
    return (
      <div className="flex h-[calc(100vh-100px)] flex-col bg-[#fbf9fc]">
        {/* Header + KPI Strip */}
        <div className="shrink-0 border-b border-[#714b67]/20 bg-[#f4eef7] px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#4a2e43]">{title}</h3>
            <span className="rounded-full bg-[#714b67]/10 px-2.5 py-0.5 text-xs font-medium text-[#714b67]">
              {data.length} nhóm phân tích
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#714b67]/15 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">
                Tổng {valueLabel.toLowerCase()}
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums text-[#714b67]">
                {totalValue.toLocaleString('vi-VN')}
              </div>
            </div>
            <div className="rounded-lg border border-[#714b67]/15 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">
                Số nhóm
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                {data.length}
              </div>
            </div>
            <div className="rounded-lg border border-[#714b67]/15 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">
                Trung bình / nhóm
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                {avgValue.toFixed(1)}
              </div>
            </div>
            <div className="rounded-lg border border-[#714b67]/15 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">
                Cao nhất
              </div>
              <div className="mt-0.5 truncate text-sm font-bold text-[#714b67]">
                {maxRow ? `${maxRow.label} (${maxRow.value})` : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Full-Height Pivot Table */}
        <div className="flex min-h-0 flex-1 flex-col overflow-x-auto">
          <table className="h-full w-full border-collapse text-left text-[13px]">
            <thead className="h-10 border-b border-[#714b67]/20 bg-[#ece4f0] text-[11px] font-semibold uppercase tracking-wide text-[#4e3147]">
              <tr>
                <th className="px-4 py-2.5 sm:px-6">Nhóm</th>
                {showSeparateCount && (
                  <th className="w-36 px-4 py-2.5 text-right">Số lượng</th>
                )}
                <th className="w-36 px-4 py-2.5 text-right">{valueLabel}</th>
                <th className="w-64 px-4 py-2.5 text-right sm:px-6">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#714b67]/10">
              {data.map((row, idx) => {
                const pct =
                  totalValue > 0 ? (row.value / totalValue) * 100 : 0;
                return (
                  <tr key={row.label} className="transition hover:bg-[#efe8f2]/65">
                    <td className="px-4 py-2.5 font-medium text-slate-800 sm:px-6">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        {row.label}
                      </span>
                    </td>
                    {showSeparateCount && (
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                        {row.count ?? 1}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {row.value.toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-2.5 sm:px-6">
                      <div className="flex items-center justify-end gap-3">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#714b67]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right text-xs font-medium tabular-nums text-slate-600">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="h-12 border-t-2 border-[#714b67]/25 bg-[#ece4f0] font-bold text-[#4a2e43]">
              <tr>
                <td className="px-4 py-3 sm:px-6">Tổng cộng</td>
                {showSeparateCount && (
                  <td className="px-4 py-3 text-right tabular-nums">
                    {totalCount || data.length}
                  </td>
                )}
                <td className="px-4 py-3 text-right tabular-nums">
                  {totalValue.toLocaleString('vi-VN')}
                </td>
                <td className="px-4 py-3 text-right tabular-nums sm:px-6">
                  100.0%
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-100px)] flex-col bg-[#fbf9fc]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#714b67]/20 bg-[#f4eef7] px-4 py-3 sm:px-6">
        <h3 className="text-sm font-bold text-[#4a2e43]">{title}</h3>
        <div className="inline-flex overflow-hidden rounded-md border border-slate-200 text-xs">
          {(['bar', 'line', 'pie'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setChartType(t)}
              className={`border-r border-slate-200 px-3 py-1.5 font-semibold uppercase last:border-r-0 transition ${
                chartType === t
                  ? 'bg-[#714b67] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 p-6">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'bar' ? (
            <BarChart
              data={data}
              margin={{ top: 16, right: 24, left: 0, bottom: 12 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(113, 75, 103, 0.06)' }}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="value" maxBarSize={56} radius={[6, 6, 0, 0]}>
                {data.map((entry, idx) => (
                  <Cell
                    key={entry.label}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Bar>
            </BarChart>
          ) : chartType === 'line' ? (
            <LineChart
              data={data}
              margin={{ top: 16, right: 24, left: 0, bottom: 12 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#714b67"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#714b67' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          ) : (
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius="72%"
                label
              >
                {data.map((entry, idx) => (
                  <Cell
                    key={entry.label}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
