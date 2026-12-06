import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { ThemeMode } from '../types';
import {
  DEFAULT_UI_STYLE_ID,
  UI_STYLE_STORAGE_KEY,
  getDefaultStyleForThemeMode,
  getUiStyleById,
  parseStoredUiStyleId,
  type UiStyleId,
  type UiStylePreset,
} from '../utils/uiStyles';

export type BackdropThemeId = 'nebula' | 'emerald' | 'solar' | 'arctic';

export const BACKDROP_THEMES: Array<{
  id: BackdropThemeId;
  label: string;
  swatch: string;
}> = [
  { id: 'nebula', label: 'Quantum Aurora', swatch: 'linear-gradient(135deg, #00B4FF, #7C3AED, #F27B13)' },
  { id: 'emerald', label: 'Synthesis Prism', swatch: 'linear-gradient(135deg, #10B981, #06B6D4, #3B82F6)' },
  { id: 'solar', label: 'Solar Flare', swatch: 'linear-gradient(135deg, #F97316, #EC4899, #6366F1)' },
  { id: 'arctic', label: 'Crystal Frost', swatch: 'linear-gradient(135deg, #38BDF8, #818CF8, #2DD4BF)' },
];

const THEME_STORAGE_KEY_V3 = 'prepskm_theme_mode_v3';
const BACKDROP_STORAGE_KEY = 'prepskm_backdrop_theme_v1';
const LITE_MODE_STORAGE_KEY = 'prepskm_lite_mode_v1';

export const THEME_MODES: Array<{ id: ThemeMode; label: string; bgHex: string }> = [
  { id: 'dark', label: 'Dark Blue Grid', bgHex: '#060A14' },
  { id: 'light', label: 'Light', bgHex: '#FFFFFF' },
  { id: 'sepia', label: 'Eye-Care Sepia', bgHex: '#FBF5E6' },
];

export interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  uiStyle: UiStyleId;
  uiStylePreset: UiStylePreset;
  setUiStyle: (styleId: UiStyleId) => void;
  resetUiStyle: () => void;
  backdropTheme: BackdropThemeId;
  setBackdropTheme: (next: BackdropThemeId) => void;
  cycleBackdropTheme: () => void;
  liteMode: boolean;
  setLiteMode: (enabled: boolean) => void;
  toggleLiteMode: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
}

function getInitialUiStyle(): UiStyleId {
  if (typeof window === 'undefined') return DEFAULT_UI_STYLE_ID;
  try {
    const storedStyle = window.localStorage.getItem(UI_STYLE_STORAGE_KEY);
    const legacyMode = window.localStorage.getItem(THEME_STORAGE_KEY_V3);
    return parseStoredUiStyleId(storedStyle, legacyMode);
  } catch {
    return DEFAULT_UI_STYLE_ID;
  }
}

function getInitialBackdropTheme(): BackdropThemeId {
  if (typeof window === 'undefined') return 'nebula';
  try {
    const stored = window.localStorage.getItem(BACKDROP_STORAGE_KEY) as BackdropThemeId | null;
    if (stored && BACKDROP_THEMES.some((t) => t.id === stored)) {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return 'nebula';
}

function getInitialLiteMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(LITE_MODE_STORAGE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    // ignore
  }
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData);
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [uiStyle, setUiStyleState] = useState<UiStyleId>(getInitialUiStyle);
  const [backdropTheme, setBackdropThemeState] = useState<BackdropThemeId>(getInitialBackdropTheme);
  const [liteMode, setLiteModeState] = useState<boolean>(getInitialLiteMode);

  const uiStylePreset = useMemo(() => getUiStyleById(uiStyle), [uiStyle]);
  const theme: ThemeMode = uiStylePreset.baseMode;

  useEffect(() => {
    const root = document.documentElement;
    const preset = getUiStyleById(uiStyle);

    if (preset.isDark) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }

    root.dataset.themeMode = preset.baseMode;
    root.dataset.uiStyle = preset.id;

    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', preset.preview.canvas);
    }

    try {
      window.localStorage.setItem(UI_STYLE_STORAGE_KEY, preset.id);
      window.localStorage.setItem(THEME_STORAGE_KEY_V3, preset.baseMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [uiStyle]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.backdrop = backdropTheme;
    try {
      window.localStorage.setItem(BACKDROP_STORAGE_KEY, backdropTheme);
    } catch {
      // Ignore storage quota errors
    }
  }, [backdropTheme]);

  useEffect(() => {
    document.documentElement.dataset.liteMode = liteMode ? '1' : '0';
    try {
      window.localStorage.setItem(LITE_MODE_STORAGE_KEY, liteMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [liteMode]);

  const setUiStyle = useCallback((styleId: UiStyleId) => {
    setUiStyleState(getUiStyleById(styleId).id);
  }, []);

  const resetUiStyle = useCallback(() => {
    setUiStyleState(DEFAULT_UI_STYLE_ID);
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setUiStyleState((prev) => {
      const currentPreset = getUiStyleById(prev);
      if (currentPreset.baseMode === mode) return prev;
      return getDefaultStyleForThemeMode(mode);
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setUiStyleState((prev) => {
      const currentMode = getUiStyleById(prev).baseMode;
      if (currentMode === 'light') return getDefaultStyleForThemeMode('sepia');
      if (currentMode === 'sepia') return getDefaultStyleForThemeMode('dark');
      return getDefaultStyleForThemeMode('light');
    });
  }, []);

  const setBackdropTheme = useCallback((next: BackdropThemeId) => {
    setBackdropThemeState(next);
  }, []);

  const cycleBackdropTheme = useCallback(() => {
    setBackdropThemeState((prev) => {
      const idx = BACKDROP_THEMES.findIndex((t) => t.id === prev);
      const nextIdx = (idx + 1) % BACKDROP_THEMES.length;
      return BACKDROP_THEMES[nextIdx].id;
    });
  }, []);

  const setLiteMode = useCallback((enabled: boolean) => {
    setLiteModeState(enabled);
  }, []);

  const toggleLiteMode = useCallback(() => {
    setLiteModeState((prev) => !prev);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      uiStyle,
      uiStylePreset,
      setUiStyle,
      resetUiStyle,
      backdropTheme,
      setBackdropTheme,
      cycleBackdropTheme,
      liteMode,
      setLiteMode,
      toggleLiteMode,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      uiStyle,
      uiStylePreset,
      setUiStyle,
      resetUiStyle,
      backdropTheme,
      setBackdropTheme,
      cycleBackdropTheme,
      liteMode,
      setLiteMode,
      toggleLiteMode,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
