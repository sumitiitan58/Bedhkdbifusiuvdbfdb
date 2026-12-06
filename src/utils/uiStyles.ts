import type { ThemeMode } from '../types';

export type UiStyleId =
  | 'dark-blue-grid'
  | 'clean-daylight'
  | 'warm-sepia-paper'
  | 'midnight-oled'
  | 'emerald-bio-lab'
  | 'royal-amethyst'
  | 'sunset-amber-focus'
  | 'mint-meadow-light'
  | 'nordic-slate-light'
  | 'cyber-mono-terminal';

export type UiStyleFilter = 'all' | 'dark' | 'light';

export interface UiStylePreset {
  id: UiStyleId;
  name: string;
  tagline: string;
  description: string;
  baseMode: ThemeMode;
  isDark: boolean;
  isDefault?: boolean;
  /** Preview palette tokens rendered inside the Settings mini-card */
  preview: {
    canvas: string;
    surface: string;
    sidebar: string;
    accent: string;
    secondaryAccent: string;
    text: string;
    mutedText: string;
    border: string;
    pattern: 'grid' | 'dots' | 'clean' | 'lined';
  };
  fontLabel: string;
  bestFor: string;
}

export const DEFAULT_UI_STYLE_ID: UiStyleId = 'dark-blue-grid';
export const UI_STYLE_STORAGE_KEY = 'prepskm_ui_style_v1';

export const UI_STYLES: readonly UiStylePreset[] = [
  {
    id: 'dark-blue-grid',
    name: 'Dark Blue Grid',
    tagline: 'Signature Prepskm Default',
    description: 'Deep navy blueprint grid with electric blue and saffron accents.',
    baseMode: 'dark',
    isDark: true,
    isDefault: true,
    preview: {
      canvas: '#060A14',
      surface: '#0E1526',
      sidebar: '#080D1A',
      accent: '#2563EB',
      secondaryAccent: '#FF7A00',
      text: '#F8FAFC',
      mutedText: '#94A3B8',
      border: 'rgba(56, 189, 248, 0.22)',
      pattern: 'grid',
    },
    fontLabel: 'Kalam + Patrick Hand',
    bestFor: 'All-round JEE & NEET prep',
  },
  {
    id: 'clean-daylight',
    name: 'Crisp Daylight',
    tagline: 'Bright Modern Light',
    description: 'Airy daylight white canvas with clean slate ink and cobalt focus.',
    baseMode: 'light',
    isDark: false,
    preview: {
      canvas: '#F8FAFC',
      surface: '#FFFFFF',
      sidebar: '#F1F5F9',
      accent: '#2563EB',
      secondaryAccent: '#F97316',
      text: '#0F172A',
      mutedText: '#475569',
      border: '#CBD5E1',
      pattern: 'dots',
    },
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'Daytime desk & sunlit rooms',
  },
  {
    id: 'warm-sepia-paper',
    name: 'Sepia Notebook',
    tagline: 'Eye-Care Parchment',
    description: 'Zero-glare warm cream paper inspired by printed NCERT textbooks.',
    baseMode: 'sepia',
    isDark: false,
    preview: {
      canvas: '#FBF5E6',
      surface: '#F5ECDA',
      sidebar: '#F2E7D0',
      accent: '#B45309',
      secondaryAccent: '#D97706',
      text: '#2C2218',
      mutedText: '#6B5844',
      border: '#DECFA8',
      pattern: 'lined',
    },
    fontLabel: 'Kalam + DM Sans',
    bestFor: '6-hour NCERT reading marathons',
  },
  {
    id: 'midnight-oled',
    name: 'Midnight AMOLED',
    tagline: 'Pure Pitch Black',
    description: 'True OLED black canvas for late-night revision and battery savings.',
    baseMode: 'dark',
    isDark: true,
    preview: {
      canvas: '#020308',
      surface: '#0B0E17',
      sidebar: '#05070D',
      accent: '#38BDF8',
      secondaryAccent: '#818CF8',
      text: '#F8FAFC',
      mutedText: '#94A3B8',
      border: 'rgba(148, 163, 184, 0.18)',
      pattern: 'clean',
    },
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'Late-night phone & tablet study',
  },
  {
    id: 'emerald-bio-lab',
    name: 'Emerald Bio Lab',
    tagline: 'Deep Botanical Dark',
    description: 'Forest-teal canvas with calming emerald and cyan laboratory accents.',
    baseMode: 'dark',
    isDark: true,
    preview: {
      canvas: '#041416',
      surface: '#092226',
      sidebar: '#05191C',
      accent: '#10B981',
      secondaryAccent: '#14B8A6',
      text: '#ECFDF5',
      mutedText: '#94B8B4',
      border: 'rgba(16, 185, 129, 0.24)',
      pattern: 'dots',
    },
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'NEET Biology & organic revision',
  },
  {
    id: 'royal-amethyst',
    name: 'Royal Indigo Studio',
    tagline: 'Deep Twilight Violet',
    description: 'Rich midnight indigo surfaces paired with soft amethyst highlights.',
    baseMode: 'dark',
    isDark: true,
    preview: {
      canvas: '#09081A',
      surface: '#13112E',
      sidebar: '#0C0A21',
      accent: '#8B5CF6',
      secondaryAccent: '#22D3EE',
      text: '#F5F3FF',
      mutedText: '#A5A3C6',
      border: 'rgba(139, 92, 246, 0.26)',
      pattern: 'dots',
    },
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'Focused mock analysis & AI tutor',
  },
  {
    id: 'sunset-amber-focus',
    name: 'Sunset Amber Desk',
    tagline: 'Warm Low-Blue-Light',
    description: 'Warm espresso desk palette with golden amber accents and zero blue glare.',
    baseMode: 'dark',
    isDark: true,
    preview: {
      canvas: '#130D0A',
      surface: '#1F1612',
      sidebar: '#17100C',
      accent: '#F97316',
      secondaryAccent: '#F59E0B',
      text: '#FFF7ED',
      mutedText: '#C2A898',
      border: 'rgba(249, 115, 22, 0.24)',
      pattern: 'clean',
    },
    fontLabel: 'Kalam + DM Sans',
    bestFor: 'Pre-sleep formula & PYQ sprints',
  },
  {
    id: 'mint-meadow-light',
    name: 'Mint Botanical',
    tagline: 'Fresh Soft Light',
    description: 'Gentle sage-tinted daylight workspace that keeps eyes relaxed.',
    baseMode: 'light',
    isDark: false,
    preview: {
      canvas: '#F1FAF6',
      surface: '#FFFFFF',
      sidebar: '#E6F5EE',
      accent: '#059669',
      secondaryAccent: '#0D9488',
      text: '#0F2922',
      mutedText: '#44685E',
      border: '#BCE3D3',
      pattern: 'dots',
    },
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'Calm morning study blocks',
  },
  {
    id: 'nordic-slate-light',
    name: 'Nordic Minimal',
    tagline: 'Editorial Swiss Light',
    description: 'Cool alabaster zero-distraction layout with crisp editorial geometry.',
    baseMode: 'light',
    isDark: false,
    preview: {
      canvas: '#EEF2F7',
      surface: '#FFFFFF',
      sidebar: '#E4EAF2',
      accent: '#1D4ED8',
      secondaryAccent: '#0284C7',
      text: '#0F172A',
      mutedText: '#475569',
      border: '#CBD5E1',
      pattern: 'clean',
    },
    fontLabel: 'DM Sans Editorial',
    bestFor: 'Distraction-free CBT mock tests',
  },
  {
    id: 'cyber-mono-terminal',
    name: 'Graph Paper Terminal',
    tagline: 'Technical Engineering Grid',
    description: 'Fine engineering graph paper with monospace headings and phosphor cyan.',
    baseMode: 'dark',
    isDark: true,
    preview: {
      canvas: '#070B0E',
      surface: '#0F171D',
      sidebar: '#0A1014',
      accent: '#06B6D4',
      secondaryAccent: '#84CC16',
      text: '#E2F1F5',
      mutedText: '#8CA6B0',
      border: 'rgba(6, 182, 212, 0.25)',
      pattern: 'grid',
    },
    fontLabel: 'JetBrains Mono + DM Sans',
    bestFor: 'Physics numericals & JEE Maths',
  },
] as const;

const UI_STYLE_MAP = new Map<UiStyleId, UiStylePreset>(
  UI_STYLES.map((preset) => [preset.id, preset])
);

export function isValidUiStyleId(value: string | null | undefined): value is UiStyleId {
  return Boolean(value && UI_STYLE_MAP.has(value as UiStyleId));
}

export function getUiStyleById(id: string | null | undefined): UiStylePreset {
  if (isValidUiStyleId(id)) {
    return UI_STYLE_MAP.get(id)!;
  }
  return UI_STYLE_MAP.get(DEFAULT_UI_STYLE_ID)!;
}

export function parseStoredUiStyleId(
  storedStyle: string | null | undefined,
  legacyThemeMode?: string | null
): UiStyleId {
  if (isValidUiStyleId(storedStyle)) {
    return storedStyle;
  }
  if (legacyThemeMode === 'light') return 'clean-daylight';
  if (legacyThemeMode === 'sepia') return 'warm-sepia-paper';
  return DEFAULT_UI_STYLE_ID;
}

export function getDefaultStyleForThemeMode(mode: ThemeMode): UiStyleId {
  if (mode === 'light') return 'clean-daylight';
  if (mode === 'sepia') return 'warm-sepia-paper';
  return 'dark-blue-grid';
}

export function filterUiStylesByCategory(filter: UiStyleFilter): UiStylePreset[] {
  if (filter === 'dark') return UI_STYLES.filter((s) => s.isDark);
  if (filter === 'light') return UI_STYLES.filter((s) => !s.isDark);
  return [...UI_STYLES];
}
