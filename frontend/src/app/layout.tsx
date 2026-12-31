import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { QueryProvider } from '@/lib/query-provider';
import { RTLProvider } from '@/components/rtl-provider';
import { MainLayout } from '@/components/layout/main-layout';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PerfumeMind AI - Intelligent Perfume Discovery',
  description:
    'AI-powered perfume intelligence platform with advanced scent analysis, similarity discovery, and personalized recommendations.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr" className="dark" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans bg-background min-h-screen`}>
        <QueryProvider>
          <RTLProvider>
            <MainLayout>
              {children}
            </MainLayout>
          </RTLProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
