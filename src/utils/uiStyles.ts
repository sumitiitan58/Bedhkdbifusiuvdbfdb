import type { ThemeMode } from '../types';
import {
  DEFAULT_THEME_ID,
  THEMES,
  THEME_STORAGE_KEY,
  getDefaultThemeForMode,
  getThemeById,
  isValidThemeId,
  parseStoredThemeId,
  type ThemeDefinition,
  type ThemeId,
} from '../config/themes';

export type UiStyleId = ThemeId;
export type UiStyleFilter = 'all' | 'dark' | 'light';
export type UiStylePreset = ThemeDefinition;

export const DEFAULT_UI_STYLE_ID: UiStyleId = DEFAULT_THEME_ID;
export const UI_STYLE_STORAGE_KEY = THEME_STORAGE_KEY;
export const UI_STYLES: readonly UiStylePreset[] = THEMES;

export function isValidUiStyleId(value: string | null | undefined): value is UiStyleId {
  return isValidThemeId(value);
}

export function getUiStyleById(id: string | null | undefined): UiStylePreset {
  return getThemeById(id);
}

export function parseStoredUiStyleId(
  storedStyle: string | null | undefined,
  legacyThemeMode?: string | null
): UiStyleId {
  return parseStoredThemeId(storedStyle, undefined, legacyThemeMode);
}

export function getDefaultStyleForThemeMode(mode: ThemeMode): UiStyleId {
  return getDefaultThemeForMode(mode);
}

export function filterUiStylesByCategory(filter: UiStyleFilter): UiStylePreset[] {
  if (filter === 'dark') return UI_STYLES.filter((s) => s.isDark);
  if (filter === 'light') return UI_STYLES.filter((s) => !s.isDark);
  return [...UI_STYLES];
}
