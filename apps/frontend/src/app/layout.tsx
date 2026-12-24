import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Modular ERP — System Health',
  description: 'Odoo-style Modular ERP Platform (NestJS + Prisma + Next.js)',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
