import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Language = 'en' | 'ar';
export type Theme = 'dark' | 'light';

interface AppState {
  // Language state
  language: Language;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;

  // Theme state
  theme: Theme;
  setTheme: (theme: Theme) => void;

  // UI direction derived from language
  direction: 'ltr' | 'rtl';
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      language: 'en',
      theme: 'dark',
      direction: 'ltr',

      setLanguage: (language: Language) =>
        set({
          language,
          direction: language === 'ar' ? 'rtl' : 'ltr',
        }),

      toggleLanguage: () => {
        const current = get().language;
        const next = current === 'en' ? 'ar' : 'en';
        set({
          language: next,
          direction: next === 'ar' ? 'rtl' : 'ltr',
        });
      },

      setTheme: (theme: Theme) => set({ theme }),
    }),
    {
      name: 'perfumemind-settings',
      partialize: (state) => ({
        language: state.language,
        theme: state.theme,
        direction: state.direction,
      }),
    },
  ),
);
