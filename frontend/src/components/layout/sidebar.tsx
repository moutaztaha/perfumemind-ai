'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Search,
  Copy,
  Sparkles,
  Building2,
  LayoutGrid,
  Settings,
  History,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItem {
  href: string;
  labelEn: string;
  labelAr: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
}

const navItems: NavItem[] = [
  { href: '/', labelEn: 'Home', labelAr: 'الرئيسية', icon: Home },
  { href: '/search', labelEn: 'Search', labelAr: 'بحث', icon: Search },
  { href: '/clone-finder', labelEn: 'Clone Finder', labelAr: 'البدائل', icon: Copy },
  { href: '/ai-recommendations', labelEn: 'AI Discovery', labelAr: 'اكتشاف ذكي', icon: Sparkles },
  { href: '/scent-journey', labelEn: 'Scent Journey', labelAr: 'رحلتي العطرية', icon: History },
  { href: '/brands', labelEn: 'Brands', labelAr: 'العلامات', icon: Building2 },
  { href: '/categories', labelEn: 'Categories', labelAr: 'التصنيفات', icon: LayoutGrid },
  { href: '/admin', labelEn: 'Admin', labelAr: 'الإدارة', icon: Settings },
];

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { language, direction } = useAppStore();

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-16 z-40 h-[calc(100vh-4rem)] w-60 overflow-y-auto',
          'border-white/[0.06] bg-background/80 backdrop-glass',
          'transition-transform duration-300 ease-in-out',
          'scrollbar-thin',
          // Desktop: always visible
          'lg:translate-x-0 lg:border-r',
          // Mobile/tablet: slide-out drawer
          direction === 'rtl'
            ? cn(
                'right-0 border-l',
                isOpen ? 'translate-x-0' : 'translate-x-full',
              )
            : cn(
                'left-0 border-r',
                isOpen ? 'translate-x-0' : '-translate-x-full',
              ),
        )}
        dir={direction}
        role="navigation"
        aria-label="Sidebar navigation"
      >
        <nav className="flex flex-col gap-1 p-4">
          {navItems.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-purple-500/10 text-purple-300 border border-purple-500/20'
                    : 'text-foreground-muted hover:bg-white/[0.05] hover:text-foreground border border-transparent',
                )}
              >
                <item.icon
                  size={18}
                  className={cn(
                    isActive ? 'text-purple-400' : 'text-foreground-subtle',
                  )}
                />
                <span>{language === 'ar' ? item.labelAr : item.labelEn}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom section */}
        <div className="mt-auto border-t border-white/[0.06] p-4">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
            <p className="text-xs text-foreground-subtle">
              {language === 'ar'
                ? 'مدعوم بالذكاء الاصطناعي'
                : 'Powered by AI Intelligence'}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
