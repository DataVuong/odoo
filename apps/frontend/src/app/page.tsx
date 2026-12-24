import Link from 'next/link';
import { HealthStatusCard } from '@/components/health-status-card';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="mb-6 text-center">
        <span className="inline-block rounded-full bg-[#714b67]/10 px-3 py-1 text-xs font-semibold text-[#714b67]">
          Phase 1 — Core ERP Platform
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Modular ERP Platform
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          NestJS + Prisma + PostgreSQL + Redis + BullMQ + Next.js
        </p>
      </div>
      <HealthStatusCard />
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-[#714b67] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5e3d56]"
        >
          Đăng nhập ERP →
        </Link>
        <Link
          href="/apps"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          Mở App Switcher
        </Link>
      </div>
    </main>
  );
}
