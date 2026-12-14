import { create } from 'zustand';
import { ThemePreference } from '../types';
import { safeGetItem, safeSetItem } from '../utils/storage';

interface ThemeState {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemePreference) => void;
  initTheme: () => void;
}

function resolveThemeValue(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'dark' || pref === 'light') return pref;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
}

function applyThemeClass(resolved: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: (safeGetItem('pennypilot_theme') as ThemePreference) || 'light',
  resolvedTheme: 'light',

  setTheme: (theme) => {
    safeSetItem('pennypilot_theme', theme);
    const resolvedTheme = resolveThemeValue(theme);
    applyThemeClass(resolvedTheme);
    set({ theme, resolvedTheme });
  },

  initTheme: () => {
    const saved =
      (safeGetItem('pennypilot_theme') as ThemePreference) || 'light';
    const resolvedTheme = resolveThemeValue(saved);
    applyThemeClass(resolvedTheme);
    set({ theme: saved, resolvedTheme });
  }
}));
