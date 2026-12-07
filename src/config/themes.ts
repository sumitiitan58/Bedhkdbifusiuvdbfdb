import type { ThemeMode } from '../types';

export type ThemeId =
  | 'esports-hud'
  | 'prepskm-dark'
  | 'neo-brutalism'
  | 'minimalist-light'
  | 'spatial-glass'
  | 'bento-dark-saas'
  | 'cyberpunk-hud'
  | 'developer-cli'
  | 'retro-pixel-rpg'
  | 'academic-notebook'
  | 'swiss-editorial'
  | 'bauhaus-modernism'
  | 'japanese-zen'
  | 'luxury-emerald-gold'
  | 'claymorphism-pastel'
  | 'comic-pop-art';

export type ThemeCategory =
  | 'Modern'
  | 'Bold & Editorial'
  | 'Tech & Gaming'
  | 'Calm & Aesthetic';

export type ThemeCategoryFilter = 'All' | ThemeCategory;

export type ThemePatternType =
  | 'grid'
  | 'dots'
  | 'ruled'
  | 'aurora'
  | 'halftone'
  | 'carbon'
  | 'swiss-grid'
  | 'pixel-grid'
  | 'washi'
  | 'clean';

export interface ThemePreviewSpec {
  canvas: string;
  surface: string;
  sidebar: string;
  accent: string;
  secondaryAccent: string;
  text: string;
  mutedText: string;
  border: string;
  borderWidth: string;
  radius: string;
  shadow: string;
  pattern: ThemePatternType;
  displayFont: string;
  botCardBg: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  shortName: string;
  category: ThemeCategory;
  tagline: string;
  description: string;
  mode: 'dark' | 'light';
  baseMode: ThemeMode;
  isDark: boolean;
  isDefault?: boolean;
  swatches: readonly [string, string, string];
  fontLabel: string;
  bestFor: string;
  preview: ThemePreviewSpec;
}

export const THEME_STORAGE_KEY = 'prepskm_active_theme';
export const DEFAULT_THEME_ID: ThemeId = 'spatial-glass';

export const THEME_CATEGORIES: readonly ThemeCategoryFilter[] = [
  'All',
  'Modern',
  'Bold & Editorial',
  'Tech & Gaming',
  'Calm & Aesthetic',
] as const;

/**
 * Modular, extensible registry of 16 deeply crafted visual identities for prepskm.in.
 * Every theme has a 100% distinct color palette (unique primary + secondary accents & canvas).
 * Default theme: 3D Spatial Glassmorphism (`spatial-glass`).
 */
export const THEMES: readonly ThemeDefinition[] = [
  {
    id: 'esports-hud',
    name: 'Esports Tournament HUD',
    shortName: 'Esports HUD',
    category: 'Tech & Gaming',
    tagline: 'Carbon-fiber weave, bevels & pro tournament blaze orange',
    description:
      'Competitive arena cockpit built on dark carbon-fiber weave, crisp chamfered CTAs, and pro blaze-orange + ice-cyan telemetry.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#0B0E14', '#FF5E00', '#00D4FF'],
    fontLabel: 'Chakra Petch + JetBrains Mono',
    bestFor: 'Ranked mocks, leaderboards & CBT sprints',
    preview: {
      canvas: '#0B0E14',
      surface: '#131823',
      sidebar: '#0E121B',
      accent: '#FF5E00',
      secondaryAccent: '#00D4FF',
      text: '#F8FAFC',
      mutedText: '#94A3B8',
      border: 'rgba(255, 94, 0, 0.45)',
      borderWidth: '1.5px',
      radius: '6px',
      shadow: '0 10px 24px -10px rgba(255, 94, 0, 0.25)',
      pattern: 'carbon',
      displayFont: '"Chakra Petch", system-ui, sans-serif',
      botCardBg: '#121826',
    },
  },
  {
    id: 'prepskm-dark',
    name: 'Midnight Blueprint Sky',
    shortName: 'Midnight Sky',
    category: 'Modern',
    tagline: 'Deep navy blueprint grid, electric sky blue & solar amber',
    description:
      'Signature deep midnight blueprint grid with luminous electric sky-blue primary CTAs and warm amber accents.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#060A14', '#38BDF8', '#F59E0B'],
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'All-round JEE & NEET prep',
    preview: {
      canvas: '#060A14',
      surface: '#0D1426',
      sidebar: '#080D1A',
      accent: '#38BDF8',
      secondaryAccent: '#F59E0B',
      text: '#F8FAFC',
      mutedText: '#94A3B8',
      border: 'rgba(56, 189, 248, 0.28)',
      borderWidth: '1px',
      radius: '12px',
      shadow: '0 8px 20px -10px rgba(0,0,0,0.7)',
      pattern: 'grid',
      displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      botCardBg: '#0B1325',
    },
  },
  {
    id: 'neo-brutalism',
    name: 'Neo-Brutalism',
    shortName: 'Neo-Brutal',
    category: 'Bold & Editorial',
    tagline: 'Warm cream, 3px ink, acid yellow & cobalt shadows',
    description:
      'Unapologetic warm cream canvas, heavy 3px black ink outlines, hard 5px shadows, vivid acid-yellow CTAs & cobalt blue blocks.',
    mode: 'light',
    baseMode: 'light',
    isDark: false,
    swatches: ['#FFFDF5', '#FFD426', '#1E5BFF'],
    fontLabel: 'Bricolage Grotesque',
    bestFor: 'High-energy sprint & poster clarity',
    preview: {
      canvas: '#FFFDF5',
      surface: '#FFFFFF',
      sidebar: '#FFF6D6',
      accent: '#FFD426',
      secondaryAccent: '#1E5BFF',
      text: '#0B0B0B',
      mutedText: '#3F3F46',
      border: '#0B0B0B',
      borderWidth: '2.5px',
      radius: '6px',
      shadow: '3px 3px 0px #0B0B0B',
      pattern: 'dots',
      displayFont: '"Bricolage Grotesque", system-ui, sans-serif',
      botCardBg: '#1E5BFF',
    },
  },
  {
    id: 'minimalist-light',
    name: 'Minimalist Light',
    shortName: 'Minimal Light',
    category: 'Modern',
    tagline: 'Crisp alabaster white, sapphire blue & diffused depth',
    description:
      'Ultra-clean alabaster canvas with whisper-soft Apple-style shadows, fine hairline borders, and crisp sapphire-blue primary accents.',
    mode: 'light',
    baseMode: 'light',
    isDark: false,
    swatches: ['#FAFAFC', '#2563EB', '#0F172A'],
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'Sunlit desks & clean focus',
    preview: {
      canvas: '#FAFAFC',
      surface: '#FFFFFF',
      sidebar: '#F3F4F6',
      accent: '#2563EB',
      secondaryAccent: '#0F172A',
      text: '#111827',
      mutedText: '#6B7280',
      border: '#E5E7EB',
      borderWidth: '1px',
      radius: '14px',
      shadow: '0 8px 24px -12px rgba(15, 23, 42, 0.14)',
      pattern: 'clean',
      displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      botCardBg: '#FFFFFF',
    },
  },
  {
    id: 'spatial-glass',
    name: '3D Spatial Glassmorphism',
    shortName: 'Spatial Glass',
    category: 'Modern',
    tagline: 'Cosmic violet aurora, frosted glass & orchid-rose glow',
    description:
      'Deep spatial indigo-violet aurora backdrop layered with translucent frosted cards, orchid-violet CTAs, and luminous rose edges.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    isDefault: true,
    swatches: ['#0F102B', '#A855F7', '#FB7185'],
    fontLabel: 'Plus Jakarta + DM Sans',
    bestFor: 'Immersive AI tutor & modern spatial feel',
    preview: {
      canvas: '#0F102B',
      surface: 'rgba(255, 255, 255, 0.10)',
      sidebar: 'rgba(18, 20, 50, 0.72)',
      accent: '#A855F7',
      secondaryAccent: '#FB7185',
      text: '#F8FAFC',
      mutedText: '#DDD6FE',
      border: 'rgba(255, 255, 255, 0.22)',
      borderWidth: '1px',
      radius: '18px',
      shadow: '0 12px 30px -10px rgba(7, 8, 28, 0.7)',
      pattern: 'aurora',
      displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      botCardBg: 'rgba(30, 24, 74, 0.65)',
    },
  },
  {
    id: 'bento-dark-saas',
    name: 'Bento Dark SaaS',
    shortName: 'Bento Zinc',
    category: 'Modern',
    tagline: 'Matte zinc-950, monochrome ice CTA & teal telemetry',
    description:
      'Precision-engineered matte obsidian zinc with surgical 1px hairline borders, crisp monochrome white CTAs, and subtle teal spotlight.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#09090B', '#F4F4F5', '#14B8A6'],
    fontLabel: 'DM Sans + JetBrains Mono',
    bestFor: 'Distraction-free Linear/Vercel workflow',
    preview: {
      canvas: '#09090B',
      surface: '#111114',
      sidebar: '#0C0C0E',
      accent: '#F4F4F5',
      secondaryAccent: '#14B8A6',
      text: '#FAFAFA',
      mutedText: '#A1A1AA',
      border: '#27272A',
      borderWidth: '1px',
      radius: '12px',
      shadow: '0 8px 24px -14px rgba(0, 0, 0, 0.9)',
      pattern: 'clean',
      displayFont: '"DM Sans", system-ui, sans-serif',
      botCardBg: '#121216',
    },
  },
  {
    id: 'cyberpunk-hud',
    name: 'Cyberpunk Neon HUD',
    shortName: 'Cyberpunk',
    category: 'Tech & Gaming',
    tagline: 'Pitch-black void, neon cyan/magenta grid & chamfered HUD',
    description:
      'High-voltage neon HUD over a deep cybernetic grid with glowing electric cyan CTAs, hot magenta channels, and sharp angular frames.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#050811', '#00F0FF', '#FF2E97'],
    fontLabel: 'Chakra Petch + JetBrains Mono',
    bestFor: 'Late-night Apex Arena & speed drills',
    preview: {
      canvas: '#050811',
      surface: '#0A1024',
      sidebar: '#070B18',
      accent: '#00F0FF',
      secondaryAccent: '#FF2E97',
      text: '#ECFEFF',
      mutedText: '#7DD3FC',
      border: 'rgba(0, 240, 255, 0.55)',
      borderWidth: '1.5px',
      radius: '4px',
      shadow: '0 0 14px rgba(0, 240, 255, 0.28)',
      pattern: 'grid',
      displayFont: '"Chakra Petch", system-ui, sans-serif',
      botCardBg: '#090F22',
    },
  },
  {
    id: 'developer-cli',
    name: 'Developer CLI Terminal',
    shortName: 'CLI Terminal',
    category: 'Tech & Gaming',
    tagline: 'Charcoal IDE, full monospace & matrix emerald/amber syntax',
    description:
      'GitHub-dark charcoal IDE aesthetic with JetBrains Mono typography throughout, emerald/amber syntax tokens & `[PROMPT]` CTAs.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#0D1117', '#3FB950', '#F0A830'],
    fontLabel: 'JetBrains Mono Everywhere',
    bestFor: 'JEE Maths, Physics & keyboard warriors',
    preview: {
      canvas: '#0D1117',
      surface: '#161B22',
      sidebar: '#0B0F14',
      accent: '#3FB950',
      secondaryAccent: '#F0A830',
      text: '#E6EDF3',
      mutedText: '#8B949E',
      border: '#30363D',
      borderWidth: '1px',
      radius: '6px',
      shadow: '0 6px 18px -10px rgba(0, 0, 0, 0.85)',
      pattern: 'grid',
      displayFont: '"JetBrains Mono", ui-monospace, monospace',
      botCardBg: '#121820',
    },
  },
  {
    id: 'retro-pixel-rpg',
    name: 'Retro 16-Bit Pixel RPG',
    shortName: '16-Bit RPG',
    category: 'Tech & Gaming',
    tagline: 'Royal pixel indigo, stepped corners & arcade gold/crimson',
    description:
      'Nostalgic 16-bit SNES quest desk with crisp 0px stepped borders, arcade typography, glowing gold XP buttons, and pixel crimson highlights.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#0E152B', '#FACC15', '#F43F5E'],
    fontLabel: 'Silkscreen + JetBrains Mono',
    bestFor: 'Gamified streaks, quests & study arena',
    preview: {
      canvas: '#0E152B',
      surface: '#172245',
      sidebar: '#111A36',
      accent: '#FACC15',
      secondaryAccent: '#F43F5E',
      text: '#FFFBEB',
      mutedText: '#93C5FD',
      border: '#60A5FA',
      borderWidth: '2px',
      radius: '0px',
      shadow: '3px 3px 0px #060916',
      pattern: 'pixel-grid',
      displayFont: '"Silkscreen", monospace',
      botCardBg: '#1B2852',
    },
  },
  {
    id: 'academic-notebook',
    name: 'Academic Notebook',
    shortName: 'Notebook',
    category: 'Calm & Aesthetic',
    tagline: 'Cream ruled paper, fountain navy ink & crimson margin',
    description:
      'Authentic warm notebook paper with ruled lines, crimson margin stripe, deep fountain-pen navy ink buttons, and handwritten warmth.',
    mode: 'light',
    baseMode: 'sepia',
    isDark: false,
    swatches: ['#FDF9EC', '#1E3A8A', '#BE123C'],
    fontLabel: 'Kalam + Patrick Hand',
    bestFor: 'Long NCERT reading & formula sheets',
    preview: {
      canvas: '#FDF9EC',
      surface: '#FFFDF6',
      sidebar: '#F7F0DB',
      accent: '#1E3A8A',
      secondaryAccent: '#BE123C',
      text: '#172554',
      mutedText: '#475569',
      border: '#C7B893',
      borderWidth: '1.5px',
      radius: '10px',
      shadow: '2px 3px 0px rgba(23, 37, 84, 0.14)',
      pattern: 'ruled',
      displayFont: '"Kalam", cursive',
      botCardBg: '#FFFDF4',
    },
  },
  {
    id: 'swiss-editorial',
    name: 'Swiss Editorial Grid',
    shortName: 'Swiss Grid',
    category: 'Bold & Editorial',
    tagline: 'Architectural 0px frames, column lines & vermilion red',
    description:
      'International Typographic Style with crisp off-white canvas, zero-radius architectural borders, and bold Swiss vermilion accents.',
    mode: 'light',
    baseMode: 'light',
    isDark: false,
    swatches: ['#F5F4F0', '#E03116', '#18181B'],
    fontLabel: 'Bricolage + DM Sans',
    bestFor: 'Structured mock analysis & precision reading',
    preview: {
      canvas: '#F5F4F0',
      surface: '#FFFFFF',
      sidebar: '#ECEAE3',
      accent: '#E03116',
      secondaryAccent: '#18181B',
      text: '#111111',
      mutedText: '#52525B',
      border: '#18181B',
      borderWidth: '1.5px',
      radius: '0px',
      shadow: 'none',
      pattern: 'swiss-grid',
      displayFont: '"Bricolage Grotesque", system-ui, sans-serif',
      botCardBg: '#FFFFFF',
    },
  },
  {
    id: 'bauhaus-modernism',
    name: 'Bauhaus Modernism',
    shortName: 'Bauhaus',
    category: 'Bold & Editorial',
    tagline: 'Primary crimson, royal cobalt & yellow geometric blocks',
    description:
      'Form-follows-function modular Bauhaus composition uniting primary red, cobalt blue, and golden yellow with crisp ink lines.',
    mode: 'light',
    baseMode: 'light',
    isDark: false,
    swatches: ['#F6F3EA', '#DC2626', '#1D4ED8'],
    fontLabel: 'Bricolage + Plus Jakarta',
    bestFor: 'Visual thinkers & creative revision',
    preview: {
      canvas: '#F6F3EA',
      surface: '#FFFFFF',
      sidebar: '#EFEAD9',
      accent: '#DC2626',
      secondaryAccent: '#1D4ED8',
      text: '#121212',
      mutedText: '#44403C',
      border: '#141414',
      borderWidth: '2px',
      radius: '2px',
      shadow: '3px 3px 0px #FACC15',
      pattern: 'clean',
      displayFont: '"Bricolage Grotesque", system-ui, sans-serif',
      botCardBg: '#FFFDF7',
    },
  },
  {
    id: 'japanese-zen',
    name: 'Japanese Zen Wabi-Sabi',
    shortName: 'Zen Wabi-Sabi',
    category: 'Calm & Aesthetic',
    tagline: 'Warm washi paper, matcha sage & terracotta clay',
    description:
      'Tranquil warm washi paper, muted matcha-sage botanical buttons, warm terracotta clay highlights, and refined editorial serif headings.',
    mode: 'light',
    baseMode: 'sepia',
    isDark: false,
    swatches: ['#F5F2EA', '#556B4A', '#B4654A'],
    fontLabel: 'Playfair Display + DM Sans',
    bestFor: 'Zero-anxiety marathon study sessions',
    preview: {
      canvas: '#F5F2EA',
      surface: '#FBF9F4',
      sidebar: '#ECE7DC',
      accent: '#556B4A',
      secondaryAccent: '#B4654A',
      text: '#25231E',
      mutedText: '#625D52',
      border: '#D5CEC0',
      borderWidth: '1px',
      radius: '10px',
      shadow: '0 6px 20px -14px rgba(37, 35, 30, 0.18)',
      pattern: 'washi',
      displayFont: '"Playfair Display", Georgia, serif',
      botCardBg: '#FBF9F4',
    },
  },
  {
    id: 'luxury-emerald-gold',
    name: 'Luxury Dark Emerald & Gold',
    shortName: 'Emerald Gold',
    category: 'Bold & Editorial',
    tagline: 'Deep forest charcoal, champagne gold & jade accents',
    description:
      'Refined collector-grade deep emerald sanctuary accented with champagne gold metallic buttons, jade highlights, and serif display type.',
    mode: 'dark',
    baseMode: 'dark',
    isDark: true,
    swatches: ['#071512', '#D4AF5A', '#34D399'],
    fontLabel: 'Playfair Display + DM Sans',
    bestFor: 'Focused evening study with quiet prestige',
    preview: {
      canvas: '#071512',
      surface: '#0C201B',
      sidebar: '#081915',
      accent: '#D4AF5A',
      secondaryAccent: '#34D399',
      text: '#F7F3E8',
      mutedText: '#A8B8B2',
      border: 'rgba(212, 175, 90, 0.36)',
      borderWidth: '1px',
      radius: '12px',
      shadow: '0 14px 32px -18px rgba(0, 0, 0, 0.85)',
      pattern: 'clean',
      displayFont: '"Playfair Display", Georgia, serif',
      botCardBg: '#0E241E',
    },
  },
  {
    id: 'claymorphism-pastel',
    name: 'Claymorphism Soft 3D Pastel',
    shortName: 'Soft 3D Clay',
    category: 'Calm & Aesthetic',
    tagline: 'Sky-lavender-peach canvas, puffy 3D pastel cards & glossy coral CTA',
    description:
      'Tactile 3D matte clay surfaces with pillowy rounded geometry, sky-lavender-peach pastel backdrop, periwinkle clay workspace cards, warm cream secondary pills, and glossy coral-orange CTAs.',
    mode: 'light',
    baseMode: 'light',
    isDark: false,
    swatches: ['#E8F1FF', '#FF673D', '#BFCBF9'],
    fontLabel: 'Bricolage + Plus Jakarta',
    bestFor: 'Friendly, tactile 3D study workspace across all sections',
    preview: {
      canvas: '#ECF1FF',
      surface: '#FFFFFF',
      sidebar: '#E6ECFF',
      accent: '#FF673D',
      secondaryAccent: '#7C86F6',
      text: '#1E1B4B',
      mutedText: '#4C4A78',
      border: 'rgba(255, 255, 255, 0.96)',
      borderWidth: '2px',
      radius: '24px',
      shadow: '0 10px 22px -8px rgba(99, 102, 241, 0.28), inset 0 3px 6px rgba(255,255,255,0.96)',
      pattern: 'aurora',
      displayFont: '"Bricolage Grotesque", system-ui, sans-serif',
      botCardBg: '#C8C5FA',
    },
  },
  {
    id: 'comic-pop-art',
    name: 'Comic Book Pop-Art',
    shortName: 'Comic Pop',
    category: 'Bold & Editorial',
    tagline: 'Canary halftone dots, hero rose-crimson & super cyan',
    description:
      'Dynamic Ben-Day halftone backdrop, crisp 3px black comic panels, hard ink drop shadows, and vibrant canary yellow + hero magenta-rose + cyan.',
    mode: 'light',
    baseMode: 'light',
    isDark: false,
    swatches: ['#FFF7CC', '#E11D48', '#00A8E8'],
    fontLabel: 'Bangers + Plus Jakarta',
    bestFor: 'Playful motivation & high-contrast energy',
    preview: {
      canvas: '#FFF7CC',
      surface: '#FFFFFF',
      sidebar: '#FFE66D',
      accent: '#E11D48',
      secondaryAccent: '#00A8E8',
      text: '#111111',
      mutedText: '#333333',
      border: '#111111',
      borderWidth: '2.5px',
      radius: '8px',
      shadow: '4px 4px 0px #111111',
      pattern: 'halftone',
      displayFont: '"Bangers", "Bricolage Grotesque", sans-serif',
      botCardBg: '#E0F7FF',
    },
  },
] as const;

const THEME_MAP = new Map<ThemeId, ThemeDefinition>(
  THEMES.map((theme) => [theme.id, theme])
);

/** Map older 10-style IDs cleanly to the upgraded 16-theme registry */
const LEGACY_STYLE_MIGRATION: Record<string, ThemeId> = {
  'dark-blue-grid': 'prepskm-dark',
  'clean-daylight': 'minimalist-light',
  'warm-sepia-paper': 'academic-notebook',
  'midnight-oled': 'bento-dark-saas',
  'emerald-bio-lab': 'luxury-emerald-gold',
  'royal-amethyst': 'spatial-glass',
  'sunset-amber-focus': 'esports-hud',
  'mint-meadow-light': 'japanese-zen',
  'nordic-slate-light': 'swiss-editorial',
  'cyber-mono-terminal': 'developer-cli',
};

export function isValidThemeId(value: string | null | undefined): value is ThemeId {
  return Boolean(value && THEME_MAP.has(value as ThemeId));
}

export function getThemeById(id: string | null | undefined): ThemeDefinition {
  if (isValidThemeId(id)) {
    return THEME_MAP.get(id)!;
  }
  if (id && id in LEGACY_STYLE_MIGRATION) {
    return THEME_MAP.get(LEGACY_STYLE_MIGRATION[id])!;
  }
  return THEME_MAP.get(DEFAULT_THEME_ID)!;
}

export function parseStoredThemeId(
  storedTheme: string | null | undefined,
  legacyStyle?: string | null,
  legacyMode?: string | null
): ThemeId {
  if (isValidThemeId(storedTheme)) {
    return storedTheme;
  }
  if (storedTheme && storedTheme in LEGACY_STYLE_MIGRATION) {
    return LEGACY_STYLE_MIGRATION[storedTheme];
  }
  if (legacyStyle) {
    if (isValidThemeId(legacyStyle)) return legacyStyle;
    if (legacyStyle in LEGACY_STYLE_MIGRATION) return LEGACY_STYLE_MIGRATION[legacyStyle];
  }
  if (legacyMode === 'dark') return 'spatial-glass';
  if (legacyMode === 'light') return 'neo-brutalism';
  if (legacyMode === 'sepia') return 'academic-notebook';
  return DEFAULT_THEME_ID;
}

export function getDefaultThemeForMode(mode: ThemeMode): ThemeId {
  if (mode === 'dark') return 'spatial-glass';
  if (mode === 'sepia') return 'academic-notebook';
  return 'neo-brutalism';
}

export function filterThemes(
  themes: readonly ThemeDefinition[],
  category: ThemeCategoryFilter,
  query: string
): ThemeDefinition[] {
  const normalizedQuery = query.trim().toLowerCase();
  return themes.filter((theme) => {
    const matchesCategory = category === 'All' || theme.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    const haystack =
      `${theme.name} ${theme.shortName} ${theme.category} ${theme.tagline} ${theme.description} ${theme.fontLabel} ${theme.mode}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function getRandomThemeId(
  currentId: ThemeId,
  randomFn: () => number = Math.random
): ThemeId {
  const candidates = THEMES.filter((t) => t.id !== currentId);
  if (candidates.length === 0) return DEFAULT_THEME_ID;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * candidates.length);
  return candidates[idx].id;
}
