import { HealthStatusCard } from '@/components/health-status-card';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="mb-6 text-center">
        <span className="inline-block rounded-full bg-[#714b67]/10 px-3 py-1 text-xs font-semibold text-[#714b67]">
          Giai đoạn 0 — Monorepo Foundation
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Modular ERP Platform
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          NestJS + Prisma + PostgreSQL + Redis + BullMQ + Next.js
        </p>
      </div>
      <HealthStatusCard />
    </main>
  );
}
