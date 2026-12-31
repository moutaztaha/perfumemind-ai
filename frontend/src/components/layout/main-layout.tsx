'use client';

import { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import { Header } from './header';
import { Sidebar } from './sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { direction } = useAppStore();

  const handleMenuToggle = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  const handleSidebarClose = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  return (
    <div className="min-h-screen bg-background" dir={direction}>
      <Header onMenuToggle={handleMenuToggle} isSidebarOpen={sidebarOpen} />
      <Sidebar isOpen={sidebarOpen} onClose={handleSidebarClose} />

      {/* Main content area */}
      <main
        className={cn(
          'min-h-[calc(100vh-4rem)] pt-16',
          'transition-all duration-300',
          // Desktop: offset by sidebar width
          direction === 'rtl' ? 'lg:pr-60' : 'lg:pl-60',
        )}
      >
        <div className="mx-auto w-full max-w-7xl overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
