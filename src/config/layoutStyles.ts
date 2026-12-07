export type LayoutStyleId =
  | 'classic-left'
  | 'top-bar-only'
  | 'right-rail'
  | 'floating-dock'
  | 'expanded-sidebar'
  | 'floating-pill-nav'
  | 'compact-minimal'
  | 'dual-studio';

export interface LayoutStyleDefinition {
  id: LayoutStyleId;
  name: string;
  shortName: string;
  tagline: string;
  bestFor: string;
  sidebarPosition: 'left' | 'right' | 'none';
  sidebarMode: 'collapsible' | 'expanded' | 'none';
  headerVariant: 'standard' | 'floating-pill' | 'compact' | 'studio';
  showBottomDock: boolean;
  showTopRibbon: boolean;
}

export const LAYOUT_STORAGE_KEY = 'prepskm_layout_style';
export const DEFAULT_LAYOUT_STYLE_ID: LayoutStyleId = 'compact-minimal';

/**
 * 8 distinct switchable UI Shell / Navigation Layout Architectures for prepskm.in.
 * Students can switch between left sidebar, right rail, top-bar only, floating macOS dock,
 * expanded dashboard sidebar, floating pill header, ultra-minimal focus shell, or dual studio.
 */
export const LAYOUT_STYLES: readonly LayoutStyleDefinition[] = [
  {
    id: 'classic-left',
    name: 'Classic Left Rail',
    shortName: 'Left Rail',
    tagline: 'Collapsible left icon rail + sleek sticky top navbar',
    bestFor: 'Balanced everyday JEE/NEET workspace',
    sidebarPosition: 'left',
    sidebarMode: 'collapsible',
    headerVariant: 'standard',
    showBottomDock: false,
    showTopRibbon: false,
  },
  {
    id: 'top-bar-only',
    name: 'Top Command Bar',
    shortName: 'Top Bar',
    tagline: 'Full-width canvas with horizontal top navigation ribbon',
    bestFor: 'Maximum horizontal reading & wide tables',
    sidebarPosition: 'none',
    sidebarMode: 'none',
    headerVariant: 'standard',
    showBottomDock: false,
    showTopRibbon: true,
  },
  {
    id: 'right-rail',
    name: 'Right Side Rail',
    shortName: 'Right Rail',
    tagline: 'Content pinned left with collapsible navigation rail on right',
    bestFor: 'Right-handed mouse & iPad thumb reach',
    sidebarPosition: 'right',
    sidebarMode: 'collapsible',
    headerVariant: 'standard',
    showBottomDock: false,
    showTopRibbon: false,
  },
  {
    id: 'floating-dock',
    name: 'Floating Bottom Dock',
    shortName: 'Bottom Dock',
    tagline: 'Clean top bar + macOS-style floating glass dock at bottom',
    bestFor: 'Modern distraction-free full-screen feel',
    sidebarPosition: 'none',
    sidebarMode: 'none',
    headerVariant: 'standard',
    showBottomDock: true,
    showTopRibbon: false,
  },
  {
    id: 'expanded-sidebar',
    name: 'Expanded Pro Sidebar',
    shortName: 'Wide Sidebar',
    tagline: 'Always-visible labeled sidebar menu + crisp dashboard header',
    bestFor: 'Fast one-click navigation with clear labels',
    sidebarPosition: 'left',
    sidebarMode: 'expanded',
    headerVariant: 'standard',
    showBottomDock: false,
    showTopRibbon: false,
  },
  {
    id: 'floating-pill-nav',
    name: 'Floating Pill Header',
    shortName: 'Floating Pill',
    tagline: 'Detached floating top pill bar + floating bottom dock',
    bestFor: 'Airy aesthetic workspace on desktop & iPad',
    sidebarPosition: 'none',
    sidebarMode: 'none',
    headerVariant: 'floating-pill',
    showBottomDock: true,
    showTopRibbon: false,
  },
  {
    id: 'compact-minimal',
    name: 'Zen Minimal Chrome',
    shortName: 'Zen Minimal',
    tagline: 'Slim 52px top bar + quick-jump ribbon, zero sidebar clutter',
    bestFor: 'Deep focus mocks, reading & late-night revision',
    sidebarPosition: 'none',
    sidebarMode: 'none',
    headerVariant: 'compact',
    showBottomDock: false,
    showTopRibbon: true,
  },
  {
    id: 'dual-studio',
    name: 'Studio Top + Right Rail',
    shortName: 'Dual Studio',
    tagline: 'Top quick-nav ribbon paired with a sleek right tool rail',
    bestFor: 'Power users jumping between Notes, CBT & AI',
    sidebarPosition: 'right',
    sidebarMode: 'collapsible',
    headerVariant: 'studio',
    showBottomDock: false,
    showTopRibbon: true,
  },
] as const;

const LAYOUT_MAP = new Map<LayoutStyleId, LayoutStyleDefinition>(
  LAYOUT_STYLES.map((style) => [style.id, style])
);

export function isValidLayoutStyleId(value: string | null | undefined): value is LayoutStyleId {
  return Boolean(value && LAYOUT_MAP.has(value as LayoutStyleId));
}

export function getLayoutStyleById(id: string | null | undefined): LayoutStyleDefinition {
  if (isValidLayoutStyleId(id)) {
    return LAYOUT_MAP.get(id)!;
  }
  return LAYOUT_MAP.get(DEFAULT_LAYOUT_STYLE_ID)!;
}

export function parseStoredLayoutStyleId(stored: string | null | undefined): LayoutStyleId {
  return isValidLayoutStyleId(stored) ? stored : DEFAULT_LAYOUT_STYLE_ID;
}
