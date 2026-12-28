'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { LayoutGrid, Search, Store } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import { useAuth } from '@/lib/auth-context';
import { ModuleIcon } from '@/lib/module-icon';

const TILE_COLORS = [
  'bg-violet-100 text-violet-700',
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-teal-100 text-teal-700',
];

export default function AppsSwitcherPage() {
  const { modules } = useAuth();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        if (e.key === 'Escape') {
          setQuery('');
          searchRef.current?.blur();
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const q = query.trim().toLowerCase();

  const installedModules = useMemo(() => {
    return modules
      .filter((m) => m.state === 'installed' && m.key !== 'base')
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.key.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q),
      );
  }, [modules, q]);

  const hasAppsModule = modules.some(
    (m) => m.state === 'installed' && m.key === 'apps',
  );
  const showStoreTile =
    !hasAppsModule &&
    (!q ||
      'cửa hàng ứng dụng'.includes(q) ||
      'cua hang ung dung'.includes(q) ||
      'cài / gỡ module'.includes(q) ||
      'store'.includes(q));
  const showShowcaseTile =
    !q ||
    'view components'.includes(q) ||
    'list / kanban / form / pivot'.includes(q);
  const totalVisible =
    installedModules.length +
    (showStoreTile ? 1 : 0) +
    (showShowcaseTile ? 1 : 0);

  return (
    <ProtectedShell>
      <div className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Gõ để tìm nhanh ứng dụng..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-2xs outline-none placeholder:text-slate-400 focus:border-[#714b67] focus:ring-2 focus:ring-[#714b67]/15"
            />
          </div>
          <p className="text-xs text-slate-500">
            Nhấn bất kỳ phím chữ nào để lọc nhanh · Esc để xóa bộ lọc
          </p>
        </div>

        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
          {installedModules.map((mod, idx) => {
            const href =
              mod.key === 'apps' || mod.key === 'base'
                ? '/apps/store'
                : mod.key === 'discuss'
                  ? '/apps/showcase'
                  : mod.routes[0]?.path || '/apps/showcase';
            return (
              <Link
                key={mod.id}
                href={href}
                className="group flex flex-col items-center gap-2.5 rounded-2xl p-4 transition hover:bg-white hover:shadow-xs"
              >
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-2xl shadow-xs transition group-hover:scale-105 ${
                    TILE_COLORS[idx % TILE_COLORS.length]
                  }`}
                >
                  <ModuleIcon name={mod.icon} className="h-8 w-8" />
                </div>
                <div className="text-center">
                  <div className="text-sm font-semibold text-slate-800">
                    {mod.name}
                  </div>
                  <div className="text-[11px] text-slate-500">{mod.category}</div>
                </div>
              </Link>
            );
          })}

          {showStoreTile && (
            <Link
              href="/apps/store"
              className="group flex flex-col items-center gap-2.5 rounded-2xl p-4 transition hover:bg-white hover:shadow-xs"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-dashed border-[#714b67]/40 bg-[#714b67]/5 text-[#714b67] transition group-hover:scale-105">
                <Store className="h-8 w-8" />
              </div>
              <div className="text-center">
                <div className="text-sm font-semibold text-[#714b67]">
                  Cửa hàng Ứng dụng
                </div>
                <div className="text-[11px] text-slate-500">Cài / Gỡ module</div>
              </div>
            </Link>
          )}

          {showShowcaseTile && (
            <Link
              href="/apps/showcase"
              className="group flex flex-col items-center gap-2.5 rounded-2xl p-4 transition hover:bg-white hover:shadow-xs"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200/80 text-slate-700 transition group-hover:scale-105">
                <LayoutGrid className="h-8 w-8" />
              </div>
              <div className="text-center">
                <div className="text-sm font-semibold text-slate-800">
                  View Components
                </div>
                <div className="text-[11px] text-slate-500">
                  List / Kanban / Form / Pivot
                </div>
              </div>
            </Link>
          )}
        </div>

        {totalVisible === 0 && (
          <div className="mt-10 rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Không tìm thấy ứng dụng nào khớp với &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>
    </ProtectedShell>
  );
}
