import { ProtectedShell } from '@/components/layout/protected-shell';

export default function ActivityReportPage() {
  return <ProtectedShell><div className="p-6"><h1 className="text-xl font-bold">Báo cáo Hoạt động</h1><p className="mt-2 text-sm text-slate-500">Báo cáo này chưa được cấu hình.</p></div></ProtectedShell>;
}
