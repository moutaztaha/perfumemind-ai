'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, Search, Globe, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import { Input } from '@/components/ui/input';

interface HeaderProps {
  onMenuToggle: () => void;
  isSidebarOpen: boolean;
}

export function Header({ onMenuToggle, isSidebarOpen }: HeaderProps) {
  const { language, toggleLanguage, direction } = useAppStore();
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-50 h-16',
        'border-b border-white/[0.06]',
        'bg-background/70 backdrop-glass',
      )}
      dir={direction}
    >
      <div className="flex h-full items-center justify-between px-4 lg:px-6">
        {/* Left section: hamburger + logo */}
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuToggle}
            className="inline-flex items-center justify-center rounded-lg p-2 text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground lg:hidden"
            aria-label={isSidebarOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isSidebarOpen}
          >
            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <Link href="/" className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight">
              <span className="text-gradient-purple">PerfumeMind</span>{' '}
              <span className="text-foreground">AI</span>
            </span>
          </Link>
        </div>

        {/* Center section: search bar (desktop) */}
        <div className="hidden flex-1 items-center justify-center px-8 md:flex">
          <div className="relative w-full max-w-md">
            <Search
              size={16}
              className={cn(
                'absolute top-1/2 -translate-y-1/2 text-foreground-muted',
                direction === 'rtl' ? 'right-3' : 'left-3',
              )}
            />
            <Input
              type="search"
              placeholder={language === 'ar' ? 'ابحث عن عطر...' : 'Search perfumes...'}
              className={cn(
                'h-9 w-full',
                direction === 'rtl' ? 'pr-9 pl-4' : 'pl-9 pr-4',
              )}
            />
          </div>
        </div>

        {/* Right section: mobile search + language toggle + nav links */}
        <div className="flex items-center gap-2">
          {/* Mobile search toggle */}
          <button
            onClick={() => setSearchOpen(!searchOpen)}
            className="inline-flex items-center justify-center rounded-lg p-2 text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground md:hidden"
            aria-label="Toggle search"
          >
            <Search size={20} />
          </button>

          {/* Desktop navigation links */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            <Link
              href="/search"
              className="rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground"
            >
              {language === 'ar' ? 'بحث' : 'Search'}
            </Link>
            <Link
              href="/clone-finder"
              className="rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground"
            >
              {language === 'ar' ? 'البدائل' : 'Clones'}
            </Link>
            <Link
              href="/ai-recommendations"
              className="rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground"
            >
              {language === 'ar' ? 'الذكاء الاصطناعي' : 'AI Discovery'}
            </Link>
            <Link
              href="/scent-journey"
              className="rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground"
            >
              {language === 'ar' ? 'رحلتي العطرية' : 'Scent Journey'}
            </Link>
          </nav>

          {/* Language toggle */}
          <button
            onClick={toggleLanguage}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-white/[0.05] hover:text-foreground"
            aria-label={`Switch to ${language === 'en' ? 'Arabic' : 'English'}`}
          >
            <Globe size={16} />
            <span className="hidden sm:inline">
              {language === 'en' ? 'عربي' : 'EN'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile search bar (expandable) */}
      {searchOpen && (
        <div className="border-t border-white/[0.06] bg-background/90 backdrop-glass px-4 py-3 md:hidden">
          <div className="relative">
            <Search
              size={16}
              className={cn(
                'absolute top-1/2 -translate-y-1/2 text-foreground-muted',
                direction === 'rtl' ? 'right-3' : 'left-3',
              )}
            />
            <Input
              type="search"
              placeholder={language === 'ar' ? 'ابحث عن عطر...' : 'Search perfumes...'}
              className={cn(
                'h-9 w-full',
                direction === 'rtl' ? 'pr-9 pl-4' : 'pl-9 pr-4',
              )}
              autoFocus
            />
          </div>
        </div>
      )}
    </header>
  );
}
