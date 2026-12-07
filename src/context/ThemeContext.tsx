import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { ThemeMode } from '../types';
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  getDefaultThemeForMode,
  getRandomThemeId,
  getThemeById,
  parseStoredThemeId,
  type ThemeDefinition,
  type ThemeId,
} from '../config/themes';
import {
  DEFAULT_LAYOUT_STYLE_ID,
  LAYOUT_STORAGE_KEY,
  getLayoutStyleById,
  parseStoredLayoutStyleId,
  type LayoutStyleDefinition,
  type LayoutStyleId,
} from '../config/layoutStyles';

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

const LEGACY_UI_STYLE_KEY = 'prepskm_ui_style_v1';
const THEME_STORAGE_KEY_V3 = 'prepskm_theme_mode_v3';
const BACKDROP_STORAGE_KEY = 'prepskm_backdrop_theme_v1';
const LITE_MODE_STORAGE_KEY = 'prepskm_lite_mode_v1';

export const THEME_MODES: Array<{ id: ThemeMode; label: string; bgHex: string }> = [
  { id: 'dark', label: 'Dark Mode', bgHex: '#0B0E14' },
  { id: 'light', label: 'Light Mode', bgHex: '#FAFAFC' },
  { id: 'sepia', label: 'Paper / Sepia', bgHex: '#FDF9EC' },
];

export interface ThemeContextValue {
  /** Primary 16-style Theme Engine API */
  activeTheme: ThemeId;
  activeThemeConfig: ThemeDefinition;
  setActiveTheme: (themeId: ThemeId) => void;
  resetTheme: () => void;
  randomizeTheme: () => ThemeId;
  isThemeStudioOpen: boolean;
  openThemeStudio: () => void;
  closeThemeStudio: () => void;
  toggleThemeStudio: () => void;

  /** 8 Switchable UI Shell / Navigation Layout Styles */
  layoutStyle: LayoutStyleId;
  activeLayoutConfig: LayoutStyleDefinition;
  setLayoutStyle: (layoutId: LayoutStyleId) => void;
  resetLayoutStyle: () => void;

  /** Backwards-compatible aliases used across existing Prepskm pages */
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  uiStyle: ThemeId;
  uiStylePreset: ThemeDefinition;
  setUiStyle: (styleId: ThemeId) => void;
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

function getInitialActiveTheme(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME_ID;
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const legacyStyle = window.localStorage.getItem(LEGACY_UI_STYLE_KEY);
    const legacyMode = window.localStorage.getItem(THEME_STORAGE_KEY_V3);
    return parseStoredThemeId(storedTheme, legacyStyle, legacyMode);
  } catch {
    return DEFAULT_THEME_ID;
  }
}

function getInitialLayoutStyle(): LayoutStyleId {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT_STYLE_ID;
  try {
    return parseStoredLayoutStyleId(window.localStorage.getItem(LAYOUT_STORAGE_KEY));
  } catch {
    return DEFAULT_LAYOUT_STYLE_ID;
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
  const [activeTheme, setActiveThemeState] = useState<ThemeId>(getInitialActiveTheme);
  const [layoutStyle, setLayoutStyleState] = useState<LayoutStyleId>(getInitialLayoutStyle);
  const [isThemeStudioOpen, setIsThemeStudioOpen] = useState<boolean>(false);
  const [backdropTheme, setBackdropThemeState] = useState<BackdropThemeId>(getInitialBackdropTheme);
  const [liteMode, setLiteModeState] = useState<boolean>(getInitialLiteMode);

  const activeThemeConfig = useMemo(() => getThemeById(activeTheme), [activeTheme]);
  const activeLayoutConfig = useMemo(() => getLayoutStyleById(layoutStyle), [layoutStyle]);
  const theme: ThemeMode = activeThemeConfig.baseMode;

  useEffect(() => {
    const root = document.documentElement;
    const config = getThemeById(activeTheme);

    if (config.isDark) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }

    root.setAttribute('data-theme', config.id);
    root.dataset.themeMode = config.baseMode;
    root.dataset.uiStyle = config.id;

    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', config.preview.canvas);
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, config.id);
      window.localStorage.setItem(LEGACY_UI_STYLE_KEY, config.id);
      window.localStorage.setItem(THEME_STORAGE_KEY_V3, config.baseMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const config = getLayoutStyleById(layoutStyle);
    root.setAttribute('data-layout-style', config.id);
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, config.id);
    } catch {
      // Ignore storage quota errors
    }
  }, [layoutStyle]);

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

  const setActiveTheme = useCallback((themeId: ThemeId) => {
    setActiveThemeState(getThemeById(themeId).id);
  }, []);

  const resetTheme = useCallback(() => {
    setActiveThemeState(DEFAULT_THEME_ID);
  }, []);

  const randomizeTheme = useCallback(() => {
    let nextId: ThemeId = DEFAULT_THEME_ID;
    setActiveThemeState((prev) => {
      nextId = getRandomThemeId(prev);
      return nextId;
    });
    return nextId;
  }, []);

  const setLayoutStyle = useCallback((layoutId: LayoutStyleId) => {
    setLayoutStyleState(getLayoutStyleById(layoutId).id);
  }, []);

  const resetLayoutStyle = useCallback(() => {
    setLayoutStyleState(DEFAULT_LAYOUT_STYLE_ID);
  }, []);

  const openThemeStudio = useCallback(() => setIsThemeStudioOpen(true), []);
  const closeThemeStudio = useCallback(() => setIsThemeStudioOpen(false), []);
  const toggleThemeStudio = useCallback(() => setIsThemeStudioOpen((v) => !v), []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setActiveThemeState((prev) => {
      const current = getThemeById(prev);
      if (current.baseMode === mode) return prev;
      return getDefaultThemeForMode(mode);
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setActiveThemeState((prev) => {
      const currentMode = getThemeById(prev).baseMode;
      if (currentMode === 'light') return getDefaultThemeForMode('sepia');
      if (currentMode === 'sepia') return getDefaultThemeForMode('dark');
      return getDefaultThemeForMode('light');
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
      activeTheme,
      activeThemeConfig,
      setActiveTheme,
      resetTheme,
      randomizeTheme,
      isThemeStudioOpen,
      openThemeStudio,
      closeThemeStudio,
      toggleThemeStudio,
      layoutStyle,
      activeLayoutConfig,
      setLayoutStyle,
      resetLayoutStyle,
      theme,
      setTheme,
      toggleTheme,
      uiStyle: activeTheme,
      uiStylePreset: activeThemeConfig,
      setUiStyle: setActiveTheme,
      resetUiStyle: resetTheme,
      backdropTheme,
      setBackdropTheme,
      cycleBackdropTheme,
      liteMode,
      setLiteMode,
      toggleLiteMode,
    }),
    [
      activeTheme,
      activeThemeConfig,
      setActiveTheme,
      resetTheme,
      randomizeTheme,
      isThemeStudioOpen,
      openThemeStudio,
      closeThemeStudio,
      toggleThemeStudio,
      layoutStyle,
      activeLayoutConfig,
      setLayoutStyle,
      resetLayoutStyle,
      theme,
      setTheme,
      toggleTheme,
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
