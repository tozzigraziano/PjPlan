import { create } from 'zustand';

export type Theme = 'light' | 'dark';
export type Lang = 'it' | 'en';

const THEME_KEY = 'pjplan.theme';
const LANG_KEY = 'pjplan.lang';

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage non disponibile (es. modalità privata): la preferenza vale solo per la sessione
  }
}

function initialTheme(): Theme {
  const stored = readStorage(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function initialLang(): Lang {
  const stored = readStorage(LANG_KEY);
  if (stored === 'it' || stored === 'en') return stored;
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'it';
}

export function applyDocumentPreferences(theme: Theme, lang: Lang): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.lang = lang;
}

interface UiState {
  theme: Theme;
  lang: Lang;
  sidebarOpen: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setLang: (lang: Lang) => void;
  setSidebarOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  theme: initialTheme(),
  lang: initialLang(),
  sidebarOpen: false,
  setTheme: (theme) => {
    writeStorage(THEME_KEY, theme);
    applyDocumentPreferences(theme, get().lang);
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
  setLang: (lang) => {
    writeStorage(LANG_KEY, lang);
    applyDocumentPreferences(get().theme, lang);
    set({ lang });
  },
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
}));
