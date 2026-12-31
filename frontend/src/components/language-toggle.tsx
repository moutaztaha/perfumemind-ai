'use client';

import { useAppStore } from '@/lib/store';
import { cn } from '@/lib/utils';

/**
 * Language toggle button that switches between English and Arabic.
 * Visible on all pages, styled with glassmorphism to match the design.
 */
export function LanguageToggle() {
  const language = useAppStore((state) => state.language);
  const toggleLanguage = useAppStore((state) => state.toggleLanguage);

  return (
    <button
      onClick={toggleLanguage}
      className={cn(
        'inline-flex items-center gap-2 px-3 py-2 rounded-lg',
        'border border-white/[0.1] bg-white/[0.05] backdrop-blur-sm',
        'text-sm font-medium text-foreground',
        'hover:bg-white/[0.1] hover:border-white/[0.2]',
        'transition-all duration-200',
        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-500/50',
        'active:scale-[0.98]',
      )}
      aria-label={language === 'en' ? 'Switch to Arabic' : 'التبديل إلى الإنجليزية'}
      title={language === 'en' ? 'Switch to Arabic' : 'التبديل إلى الإنجليزية'}
    >
      <span className="text-base leading-none" aria-hidden="true">
        {language === 'en' ? '🌐' : '🌐'}
      </span>
      <span className={cn(
        'font-semibold',
        language === 'ar' && 'font-arabic',
      )}>
        {language === 'en' ? 'EN' : 'AR'}
      </span>
      <span className="text-foreground-muted text-xs">
        {language === 'en' ? '| عربي' : '| English'}
      </span>
    </button>
  );
}
