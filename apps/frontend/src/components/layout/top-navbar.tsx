'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Store,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export function TopNavbar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, modules, switchCompany, logout } = useAuth();
  const [companyOpen, setCompanyOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [discussOpen, setDiscussOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [crmSalesOpen, setCrmSalesOpen] = useState(false);
  const [crmReportOpen, setCrmReportOpen] = useState(false);
  const [crmConfigOpen, setCrmConfigOpen] = useState(false);

  const closeAllMenus = () => {
    setCompanyOpen(false);
    setUserOpen(false);
    setActivitiesOpen(false);
    setDiscussOpen(false);
    setCrmSalesOpen(false);
    setCrmReportOpen(false);
    setCrmConfigOpen(false);
  };

  const installedModules = modules.filter((m) => m.state === 'installed');
  const activeModule = installedModules.find((m) =>
    m.routes.some((r) => r.path !== '/apps' && pathname.startsWith(r.path)),
  );
  const moduleRoutes = activeModule?.key === 'settings'
    ? [
        { label: 'Công ty', path: '/settings' },
        { label: 'Thuế & Tiền tệ', path: '/settings?tab=taxes' },
        { label: 'Phân quyền & Sequence', path: '/settings?tab=sequences' },
        { label: 'Lưu trữ danh bạ', path: '/settings?tab=archive' },
      ]
    : activeModule?.routes ?? [];
  const isRouteActive = (path: string) => {
    const [routePath, routeQuery = ''] = path.split('?');
    if (pathname !== routePath) return false;

    const expected = new URLSearchParams(routeQuery);
    if ([...expected.entries()].some(([key, value]) => searchParams.get(key) !== value)) {
      return false;
    }

    const hasTabSiblings = moduleRoutes.some(
      (item) => item.path.startsWith(`${routePath}?tab=`),
    );
    return Boolean(routeQuery) || !hasTabSiblings || !searchParams.has('tab');
  };
  const activeCompany = user?.companies.find(
    (c) => c.id === user.activeCompanyId,
  );

  const handleSwitchCompany = async (companyId: string) => {
    if (companyId === user?.activeCompanyId) {
      setCompanyOpen(false);
      return;
    }
    setSwitching(true);
    try {
      await switchCompany(companyId);
      setCompanyOpen(false);
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  const brandLabel = activeModule?.name || 'Modular ERP';

  return (
    <header className="sticky top-0 z-40 flex h-12 items-center justify-between border-b border-white/10 bg-[#714b67] px-3.5 text-white shadow-xs">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/apps"
          title="App Switcher"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white/90 transition hover:bg-white/15 hover:text-white"
        >
          <LayoutGrid className="h-[18px] w-[18px]" />
        </Link>

        <Link
          href={activeModule?.routes[0]?.path || '/apps'}
          className="shrink-0 pr-2 text-[14px] font-semibold tracking-tight text-white"
        >
          {brandLabel}
        </Link>

        <nav className="ml-1 hidden items-center gap-0.5 md:flex">
          {pathname.startsWith('/apps') ? (
            <>
              <Link
                href="/apps"
                className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                  pathname === '/apps'
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                App Switcher
              </Link>
              <Link
                href="/apps/store"
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                  pathname === '/apps/store'
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                Cửa hàng
              </Link>
              <Link
                href="/apps/showcase"
                className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                  pathname === '/apps/showcase'
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                View Components
              </Link>
            </>
          ) : activeModule?.key === 'crm' ? (
            <>
              <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setCrmSalesOpen(false); }}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setCrmSalesOpen(false); }}>
                <button type="button" aria-expanded={crmSalesOpen} onClick={() => { const next = !crmSalesOpen; closeAllMenus(); setCrmSalesOpen(next); }} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] font-medium ${pathname === '/crm' ? 'bg-white/20' : 'text-white/80 hover:bg-white/10'}`}>
                  Pipeline <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {crmSalesOpen && (
                  <div className="absolute left-0 top-full z-50 mt-2 w-44 rounded-lg border border-slate-200 bg-white p-1.5 text-sm text-slate-800 shadow-lg">
                    {[
                      ['Pipeline', '/crm'],
                      ['Khách hàng', '/contacts?filters=customer'],
                    ].map(([label, path]) => (
                      <Link key={path} href={path} onClick={closeAllMenus} className={`block rounded px-3 py-2 hover:bg-slate-100 ${pathname === path ? 'bg-slate-100 font-semibold' : ''}`}>
                        {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setCrmReportOpen(false); }}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setCrmReportOpen(false); }}>
                <button type="button" aria-expanded={crmReportOpen} onClick={() => { const next = !crmReportOpen; closeAllMenus(); setCrmReportOpen(next); }} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] font-medium ${pathname.startsWith('/crm/reports') || pathname === '/crm/forecast' ? 'bg-white/20' : 'text-white/80 hover:bg-white/10'}`}>
                  Báo cáo <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {crmReportOpen && (
                  <div className="absolute left-0 top-full z-50 mt-2 w-48 rounded-lg border border-slate-200 bg-white p-1.5 text-sm text-slate-800 shadow-lg">
                    {[
                      ['Dự báo', '/crm/forecast'], ['Quy trình', '/crm/reports/pipeline'],
                      ['Lead', '/crm/reports/leads'], ['Hoạt động', '/crm/reports/activities'],
                    ].map(([label, path]) => (
                      <Link key={path} href={path} onClick={closeAllMenus} className={`block rounded px-3 py-2 hover:bg-slate-100 ${pathname === path ? 'bg-slate-100 font-semibold' : ''}`}>
                        {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setCrmConfigOpen(false); }}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setCrmConfigOpen(false); }}>
                <button type="button" aria-expanded={crmConfigOpen} onClick={() => { const next = !crmConfigOpen; closeAllMenus(); setCrmConfigOpen(next); }} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] font-medium ${pathname.startsWith('/crm/config') ? 'bg-white/20' : 'text-white/80 hover:bg-white/10'}`}>
                  Cấu hình <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {crmConfigOpen && (
                  <div className="absolute left-0 top-full z-50 mt-2 w-52 rounded-lg border border-slate-200 bg-white p-1.5 text-sm text-slate-800 shadow-lg">
                    {[
                      ['Bộ phận phụ trách', 'teams'],
                      ['Lý do không đạt', 'reasons'],
                      ['Loại hoạt động', 'activity-types'],
                    ].map(([label, section]) => (
                      <Link key={section} href={`/crm/config?section=${section}`} onClick={() => setCrmConfigOpen(false)}
                        className={`block rounded px-3 py-2 hover:bg-slate-100 ${searchParams.get('section') === section ? 'bg-slate-100 font-semibold' : ''}`}>
                        {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            moduleRoutes.map((route) => (
              <Link
                key={route.path}
                href={route.path}
                className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                  isRouteActive(route.path)
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                {route.label}
              </Link>
            ))
          )}
        </nav>
      </div>

      <div className="flex items-center gap-1">
        {/* Activities Bell Popover */}
        <div className="relative">
          <button
            type="button"
            title="Hoạt động (Activities)"
            onClick={() => {
              const next = !activitiesOpen;
              closeAllMenus();
              setActivitiesOpen(next);
            }}
            className={`relative flex h-8 w-8 items-center justify-center rounded-lg transition ${
              activitiesOpen ? 'bg-white/20' : 'hover:bg-white/15'
            }`}
          >
            <Bell className="h-4 w-4" />
          </button>

          {activitiesOpen && (
            <div className="absolute right-0 mt-1 w-72 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-lg">
              <div className="border-b border-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-900">
                Hoạt động cần làm (Activities)
              </div>
              <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                Không có hoạt động quá hạn hoặc đến hạn hôm nay.
              </div>
            </div>
          )}
        </div>

        {/* Discuss / Inbox Popover */}
        <div className="relative">
          <button
            type="button"
            title="Thảo luận (Discuss)"
            onClick={() => {
              const next = !discussOpen;
              closeAllMenus();
              setDiscussOpen(next);
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              discussOpen ? 'bg-white/20' : 'hover:bg-white/15'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
          </button>

          {discussOpen && (
            <div className="absolute right-0 mt-1 w-72 rounded-lg border border-slate-200 bg-white text-slate-800 shadow-lg">
              <div className="border-b border-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-900">
                Thảo luận & Hộp thư đến
              </div>
              <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                Chưa có tin nhắn mới. Các thông báo từ Chatter và kênh chat sẽ
                hiển thị tại đây.
              </div>
            </div>
          )}
        </div>

        {/* Company Switcher */}
        <div className="relative">
          <button
            type="button"
            disabled={switching}
            onClick={() => {
              const next = !companyOpen;
              closeAllMenus();
              setCompanyOpen(next);
            }}
            className="flex h-8 items-center gap-1.5 rounded px-2 text-xs font-medium hover:bg-white/15"
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <span className="max-w-[130px] truncate hidden sm:inline">
              {activeCompany?.name || 'Công ty'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </button>

          {companyOpen && (
            <div className="absolute right-0 mt-1 w-56 rounded-lg border border-slate-200 bg-white py-1 text-slate-800 shadow-lg">
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Chuyển công ty
              </div>
              {user?.companies.map((c) => {
                const isActive = c.id === user.activeCompanyId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void handleSwitchCompany(c.id)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-100"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.code} · {c.currency}
                      </div>
                    </div>
                    {isActive && <Check className="h-4 w-4 text-[#714b67]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* User Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !userOpen;
              closeAllMenus();
              setUserOpen(next);
            }}
            className="flex h-8 items-center gap-1.5 rounded px-2 text-xs font-medium hover:bg-white/15"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
              <UserIcon className="h-3.5 w-3.5" />
            </span>
            <span className="max-w-[110px] truncate hidden sm:inline">
              {user?.fullName || 'User'}
            </span>
          </button>

          {userOpen && (
            <div className="absolute right-0 mt-1 w-52 rounded-lg border border-slate-200 bg-white py-1 text-slate-800 shadow-lg">
              <div className="border-b border-slate-100 px-3 py-2">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {user?.fullName}
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {user?.email}
                </div>
              </div>
              <Link
                href="/"
                onClick={() => setUserOpen(false)}
                className="block px-3 py-2 text-xs hover:bg-slate-100"
              >
                System Health
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
