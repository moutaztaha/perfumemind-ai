'use client';

import { useEffect, type ReactNode } from 'react';
import { useAppStore } from '@/lib/store';

interface RTLProviderProps {
  children: ReactNode;
}

/**
 * Client component that wraps the app and applies RTL/LTR direction.
 * Reads language/direction from Zustand store and updates the document
 * attributes (dir, lang) on language change.
 */
export function RTLProvider({ children }: RTLProviderProps) {
  const language = useAppStore((state) => state.language);
  const direction = useAppStore((state) => state.direction);

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('dir', direction);
    html.setAttribute('lang', language);
  }, [language, direction]);

  return <>{children}</>;
}
