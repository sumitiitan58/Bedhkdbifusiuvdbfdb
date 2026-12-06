import type { ThemeMode } from '../types';

export const THEME_STORAGE_KEY = 'prepskm_theme_mode_v3';

export function parseStoredTheme(raw: string | null | undefined): ThemeMode | null {
  if (raw === 'light' || raw === 'sepia' || raw === 'dark') {
    return raw;
  }
  return null;
}

export function resolveInitialTheme(
  storedRaw: string | null | undefined,
  _systemPrefersDark: boolean
): ThemeMode {
  return parseStoredTheme(storedRaw) ?? 'dark';
}

export function getNextTheme(current: ThemeMode): ThemeMode {
  if (current === 'light') return 'sepia';
  if (current === 'sepia') return 'dark';
  return 'light';
}
