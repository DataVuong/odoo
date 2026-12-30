import Link from 'next/link';
import { BarChart3, Workflow } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';

export default function CrmReportsPage() {
  return (
    <ProtectedShell>
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <h1 className="text-xl font-bold text-slate-900">Báo cáo CRM</h1>
        <Link href="/crm/forecast" className="flex max-w-md items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:border-[#714b67]">
          <BarChart3 className="h-5 w-5 text-[#714b67]" />
          <div>
            <p className="font-semibold text-slate-900">Dự báo</p>
            <p className="text-sm text-slate-500">Doanh thu kỳ vọng và dự báo theo xác suất chốt.</p>
          </div>
        </Link>
        <Link href="/crm/reports/pipeline" className="flex max-w-md items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:border-[#714b67]">
          <Workflow className="h-5 w-5 text-[#714b67]" />
          <div><p className="font-semibold text-slate-900">Phân tích quy trình</p>
            <p className="text-sm text-slate-500">Phân tích cơ hội theo giai đoạn và tháng đóng.</p></div>
        </Link>
      </div>
    </ProtectedShell>
  );
}
