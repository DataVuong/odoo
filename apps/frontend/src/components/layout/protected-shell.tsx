'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { TopNavbar } from './top-navbar';

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f7f9]">
        <Loader2 className="h-6 w-6 animate-spin text-[#714b67]" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f3eff6] text-slate-900">
      <Suspense fallback={null}>
        <TopNavbar />
      </Suspense>
      <main key={user.activeCompanyId} className="flex-1">
        {children}
      </main>
    </div>
  );
}
