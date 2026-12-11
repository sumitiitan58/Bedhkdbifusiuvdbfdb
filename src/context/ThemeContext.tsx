import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { ThemeMode } from '../types';
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  getDefaultThemeForMode,
  getRandomThemeId,
  getThemeById,
  isValidThemeId,
  parseStoredThemeId,
  type ThemeDefinition,
  type ThemeId,
} from '../config/themes';
import {
  DEFAULT_LAYOUT_STYLE_ID,
  LAYOUT_STORAGE_KEY,
  getLayoutStyleById,
  isValidLayoutStyleId,
  parseStoredLayoutStyleId,
  type LayoutStyleDefinition,
  type LayoutStyleId,
} from '../config/layoutStyles';
import {
  saveAppearanceDefaults,
  subscribeAppearanceDefaults,
} from '../services/firestoreService';
import { useAuth } from './AuthContext';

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

const THEME_USER_OVERRIDE_KEY = 'prepskm_theme_user_override';
const LAYOUT_USER_OVERRIDE_KEY = 'prepskm_layout_user_override';
const SITE_DEFAULT_THEME_CACHE_KEY = 'prepskm_site_default_theme';
const SITE_DEFAULT_LAYOUT_CACHE_KEY = 'prepskm_site_default_layout';

export const THEME_MODES: Array<{ id: ThemeMode; label: string; bgHex: string }> = [
  { id: 'dark', label: 'Dark Mode', bgHex: '#0F102B' },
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

  /** Admin-configurable live global site defaults (synced via Firebase RTDB + Firestore) */
  siteDefaultTheme: ThemeId;
  siteDefaultLayoutStyle: LayoutStyleId;
  canCustomizeAppearance: boolean;
  savingSiteDefaults: boolean;
  saveSiteAppearanceDefaults: (
    themeId: ThemeId,
    layoutId: LayoutStyleId,
    updatedBy?: string
  ) => Promise<void>;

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

function getCachedSiteDefaultTheme(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME_ID;
  try {
    const cached = window.localStorage.getItem(SITE_DEFAULT_THEME_CACHE_KEY);
    if (isValidThemeId(cached)) return cached;
  } catch {
    // ignore
  }
  return DEFAULT_THEME_ID;
}

function getCachedSiteDefaultLayout(): LayoutStyleId {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT_STYLE_ID;
  try {
    const cached = window.localStorage.getItem(SITE_DEFAULT_LAYOUT_CACHE_KEY);
    if (isValidLayoutStyleId(cached)) return cached;
  } catch {
    // ignore
  }
  return DEFAULT_LAYOUT_STYLE_ID;
}

function hasUserThemeOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(THEME_USER_OVERRIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function hasUserLayoutOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LAYOUT_USER_OVERRIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function getInitialActiveTheme(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME_ID;
  try {
    if (hasUserThemeOverride()) {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      const legacyStyle = window.localStorage.getItem(LEGACY_UI_STYLE_KEY);
      const legacyMode = window.localStorage.getItem(THEME_STORAGE_KEY_V3);
      return parseStoredThemeId(storedTheme, legacyStyle, legacyMode);
    }
    return getCachedSiteDefaultTheme();
  } catch {
    return DEFAULT_THEME_ID;
  }
}

function getInitialLayoutStyle(): LayoutStyleId {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT_STYLE_ID;
  try {
    if (hasUserLayoutOverride()) {
      return parseStoredLayoutStyleId(window.localStorage.getItem(LAYOUT_STORAGE_KEY));
    }
    return getCachedSiteDefaultLayout();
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
  const { isAdmin } = useAuth();
  const [siteDefaultTheme, setSiteDefaultTheme] = useState<ThemeId>(getCachedSiteDefaultTheme);
  const [siteDefaultLayoutStyle, setSiteDefaultLayoutStyle] = useState<LayoutStyleId>(
    getCachedSiteDefaultLayout
  );
  const [savingSiteDefaults, setSavingSiteDefaults] = useState(false);

  const [activeTheme, setActiveThemeState] = useState<ThemeId>(getCachedSiteDefaultTheme);
  const [layoutStyle, setLayoutStyleState] = useState<LayoutStyleId>(getCachedSiteDefaultLayout);
  const [isThemeStudioOpen, setIsThemeStudioOpen] = useState<boolean>(false);
  const [backdropTheme, setBackdropThemeState] = useState<BackdropThemeId>(getInitialBackdropTheme);
  const [liteMode, setLiteModeState] = useState<boolean>(getInitialLiteMode);

  // Non-admin visitors always receive the Admin's live global Theme & Navigation Layout
  const effectiveTheme: ThemeId = isAdmin ? activeTheme : siteDefaultTheme;
  const effectiveLayoutStyle: LayoutStyleId = isAdmin ? layoutStyle : siteDefaultLayoutStyle;

  const activeThemeConfig = useMemo(() => getThemeById(effectiveTheme), [effectiveTheme]);
  const activeLayoutConfig = useMemo(() => getLayoutStyleById(effectiveLayoutStyle), [effectiveLayoutStyle]);
  const theme: ThemeMode = activeThemeConfig.baseMode;

  // Live subscription to Admin-configured site-wide defaults (Firebase RTDB + Firestore)
  useEffect(() => {
    const unsub = subscribeAppearanceDefaults((remote) => {
      const nextTheme: ThemeId =
        remote && isValidThemeId(remote.defaultThemeId)
          ? remote.defaultThemeId
          : DEFAULT_THEME_ID;
      const nextLayout: LayoutStyleId =
        remote && isValidLayoutStyleId(remote.defaultLayoutStyleId)
          ? remote.defaultLayoutStyleId
          : DEFAULT_LAYOUT_STYLE_ID;

      setSiteDefaultTheme(nextTheme);
      setSiteDefaultLayoutStyle(nextLayout);

      try {
        window.localStorage.setItem(SITE_DEFAULT_THEME_CACHE_KEY, nextTheme);
        window.localStorage.setItem(SITE_DEFAULT_LAYOUT_CACHE_KEY, nextLayout);
      } catch {
        // ignore storage quota errors
      }

      if (!isAdmin || !hasUserThemeOverride()) {
        setActiveThemeState(nextTheme);
      }
      if (!isAdmin || !hasUserLayoutOverride()) {
        setLayoutStyleState(nextLayout);
      }
    });
    return () => unsub();
  }, [isAdmin]);

  // If user signs out of Admin, immediately snap back to the live site-wide defaults and close studio
  useEffect(() => {
    if (!isAdmin) {
      setIsThemeStudioOpen(false);
      setActiveThemeState(siteDefaultTheme);
      setLayoutStyleState(siteDefaultLayoutStyle);
    } else {
      if (hasUserThemeOverride()) {
        setActiveThemeState(getInitialActiveTheme());
      }
      if (hasUserLayoutOverride()) {
        setLayoutStyleState(getInitialLayoutStyle());
      }
    }
  }, [isAdmin, siteDefaultTheme, siteDefaultLayoutStyle]);

  useEffect(() => {
    const root = document.documentElement;
    const config = getThemeById(effectiveTheme);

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
  }, [effectiveTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const config = getLayoutStyleById(effectiveLayoutStyle);
    root.setAttribute('data-layout-style', config.id);
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, config.id);
    } catch {
      // Ignore storage quota errors
    }
  }, [effectiveLayoutStyle]);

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

  const setActiveTheme = useCallback(
    (themeId: ThemeId) => {
      if (!isAdmin) return;
      const resolved = getThemeById(themeId).id;
      try {
        window.localStorage.setItem(THEME_USER_OVERRIDE_KEY, '1');
      } catch {
        // ignore
      }
      setActiveThemeState(resolved);
    },
    [isAdmin]
  );

  const resetTheme = useCallback(() => {
    try {
      window.localStorage.removeItem(THEME_USER_OVERRIDE_KEY);
    } catch {
      // ignore
    }
    setActiveThemeState(siteDefaultTheme);
  }, [siteDefaultTheme]);

  const randomizeTheme = useCallback(() => {
    if (!isAdmin) return siteDefaultTheme;
    try {
      window.localStorage.setItem(THEME_USER_OVERRIDE_KEY, '1');
    } catch {
      // ignore
    }
    let nextId: ThemeId = siteDefaultTheme;
    setActiveThemeState((prev) => {
      nextId = getRandomThemeId(prev);
      return nextId;
    });
    return nextId;
  }, [isAdmin, siteDefaultTheme]);

  const setLayoutStyle = useCallback(
    (layoutId: LayoutStyleId) => {
      if (!isAdmin) return;
      const resolved = getLayoutStyleById(layoutId).id;
      try {
        window.localStorage.setItem(LAYOUT_USER_OVERRIDE_KEY, '1');
      } catch {
        // ignore
      }
      setLayoutStyleState(resolved);
    },
    [isAdmin]
  );

  const resetLayoutStyle = useCallback(() => {
    try {
      window.localStorage.removeItem(LAYOUT_USER_OVERRIDE_KEY);
    } catch {
      // ignore
    }
    setLayoutStyleState(siteDefaultLayoutStyle);
  }, [siteDefaultLayoutStyle]);

  const saveSiteAppearanceDefaults = useCallback(
    async (themeId: ThemeId, layoutId: LayoutStyleId, updatedBy?: string) => {
      const safeTheme = getThemeById(themeId).id;
      const safeLayout = getLayoutStyleById(layoutId).id;
      setSavingSiteDefaults(true);
      try {
        await saveAppearanceDefaults({
          defaultThemeId: safeTheme,
          defaultLayoutStyleId: safeLayout,
          updatedBy,
        });
        setSiteDefaultTheme(safeTheme);
        setSiteDefaultLayoutStyle(safeLayout);
        setActiveThemeState(safeTheme);
        setLayoutStyleState(safeLayout);
        try {
          window.localStorage.setItem(SITE_DEFAULT_THEME_CACHE_KEY, safeTheme);
          window.localStorage.setItem(SITE_DEFAULT_LAYOUT_CACHE_KEY, safeLayout);
          window.localStorage.removeItem(THEME_USER_OVERRIDE_KEY);
          window.localStorage.removeItem(LAYOUT_USER_OVERRIDE_KEY);
        } catch {
          // ignore
        }
      } finally {
        setSavingSiteDefaults(false);
      }
    },
    []
  );

  const openThemeStudio = useCallback(() => {
    if (!isAdmin) return;
    setIsThemeStudioOpen(true);
  }, [isAdmin]);
  const closeThemeStudio = useCallback(() => setIsThemeStudioOpen(false), []);
  const toggleThemeStudio = useCallback(() => {
    if (!isAdmin) return;
    setIsThemeStudioOpen((v) => !v);
  }, [isAdmin]);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      if (!isAdmin) return;
      try {
        window.localStorage.setItem(THEME_USER_OVERRIDE_KEY, '1');
      } catch {
        // ignore
      }
      setActiveThemeState((prev) => {
        const current = getThemeById(prev);
        if (current.baseMode === mode) return prev;
        return getDefaultThemeForMode(mode);
      });
    },
    [isAdmin]
  );

  const toggleTheme = useCallback(() => {
    if (!isAdmin) return;
    try {
      window.localStorage.setItem(THEME_USER_OVERRIDE_KEY, '1');
    } catch {
      // ignore
    }
    setActiveThemeState((prev) => {
      const currentMode = getThemeById(prev).baseMode;
      if (currentMode === 'light') return getDefaultThemeForMode('sepia');
      if (currentMode === 'sepia') return getDefaultThemeForMode('dark');
      return getDefaultThemeForMode('light');
    });
  }, [isAdmin]);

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
      activeTheme: effectiveTheme,
      activeThemeConfig,
      setActiveTheme,
      resetTheme,
      randomizeTheme,
      isThemeStudioOpen: isAdmin && isThemeStudioOpen,
      openThemeStudio,
      closeThemeStudio,
      toggleThemeStudio,
      layoutStyle: effectiveLayoutStyle,
      activeLayoutConfig,
      setLayoutStyle,
      resetLayoutStyle,
      siteDefaultTheme,
      siteDefaultLayoutStyle,
      canCustomizeAppearance: isAdmin,
      savingSiteDefaults,
      saveSiteAppearanceDefaults,
      theme,
      setTheme,
      toggleTheme,
      uiStyle: effectiveTheme,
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
      effectiveTheme,
      activeThemeConfig,
      setActiveTheme,
      resetTheme,
      randomizeTheme,
      isAdmin,
      isThemeStudioOpen,
      openThemeStudio,
      closeThemeStudio,
      toggleThemeStudio,
      effectiveLayoutStyle,
      activeLayoutConfig,
      setLayoutStyle,
      resetLayoutStyle,
      siteDefaultTheme,
      siteDefaultLayoutStyle,
      savingSiteDefaults,
      saveSiteAppearanceDefaults,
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
