import { useMemo, useState } from 'react';
import { Check, Dices, RotateCcw, Search, X } from 'lucide-react';
import {
  THEMES,
  THEME_CATEGORIES,
  filterThemes,
  type ThemeCategoryFilter,
  type ThemeDefinition,
} from '../../config/themes';
import { useTheme } from '../../context/ThemeContext';
import { playClick, playSuccess } from '../../utils/soundEffects';

function getPreviewPatternBg(theme: ThemeDefinition): string {
  const { pattern, border, accent, secondaryAccent } = theme.preview;
  switch (pattern) {
    case 'grid':
      return `linear-gradient(${border} 1px, transparent 1px), linear-gradient(90deg, ${border} 1px, transparent 1px)`;
    case 'pixel-grid':
      return `linear-gradient(rgba(96,165,250,0.16) 2px, transparent 2px), linear-gradient(90deg, rgba(96,165,250,0.16) 2px, transparent 2px)`;
    case 'dots':
      return `radial-gradient(${border} 1px, transparent 1px)`;
    case 'halftone':
      return `radial-gradient(${accent}33 1.8px, transparent 1.9px), radial-gradient(${secondaryAccent}2e 1.3px, transparent 1.5px)`;
    case 'ruled':
      return `linear-gradient(90deg, transparent 16px, rgba(225,29,72,0.28) 16px, rgba(225,29,72,0.28) 17px, transparent 17px), repeating-linear-gradient(transparent, transparent 11px, rgba(30,58,138,0.14) 11px, rgba(30,58,138,0.14) 12px)`;
    case 'swiss-grid':
      return `linear-gradient(90deg, rgba(24,24,27,0.10) 1px, transparent 1px)`;
    case 'aurora':
      return `radial-gradient(circle at 18% 20%, ${secondaryAccent}55, transparent 58%), radial-gradient(circle at 86% 80%, ${accent}48, transparent 56%)`;
    case 'carbon':
      return `repeating-linear-gradient(45deg, rgba(255,255,255,0.05) 0 2px, transparent 2px 7px), repeating-linear-gradient(-45deg, ${accent}1a 0 2px, transparent 2px 7px)`;
    case 'washi':
      return `radial-gradient(circle at 20% 20%, ${accent}18, transparent 55%), radial-gradient(rgba(37,35,30,0.08) 1px, transparent 1px)`;
    default:
      return 'none';
  }
}

function getPreviewPatternSize(theme: ThemeDefinition): string {
  switch (theme.preview.pattern) {
    case 'grid':
      return '14px 14px, 14px 14px';
    case 'pixel-grid':
      return '12px 12px, 12px 12px';
    case 'dots':
      return '10px 10px';
    case 'halftone':
      return '11px 11px, 11px 11px';
    case 'ruled':
      return '100% 100%, 100% 12px';
    case 'swiss-grid':
      return '28px 100%';
    case 'carbon':
      return '10px 10px, 10px 10px';
    case 'washi':
      return '100% 100%, 12px 12px';
    default:
      return 'auto';
  }
}

interface ThemeSelectorGridProps {
  compact?: boolean;
  onSelectTheme?: (themeId: ThemeDefinition['id']) => void;
}

export function ThemeSelectorGrid({ compact = false, onSelectTheme }: ThemeSelectorGridProps) {
  const {
    activeTheme,
    activeThemeConfig,
    siteDefaultTheme,
    setActiveTheme,
    resetTheme,
    randomizeTheme,
  } = useTheme();
  const [category, setCategory] = useState<ThemeCategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const visibleThemes = useMemo(
    () => filterThemes(THEMES, category, searchQuery),
    [category, searchQuery]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<ThemeCategoryFilter, number> = {
      All: THEMES.length,
      Modern: 0,
      'Bold & Editorial': 0,
      'Tech & Gaming': 0,
      'Calm & Aesthetic': 0,
    };
    for (const theme of THEMES) {
      counts[theme.category] += 1;
    }
    return counts;
  }, []);

  const handleSelect = (themeId: ThemeDefinition['id']) => {
    playSuccess();
    setActiveTheme(themeId);
    onSelectTheme?.(themeId);
  };

  const handleSurpriseMe = () => {
    playSuccess();
    const next = randomizeTheme();
    onSelectTheme?.(next);
  };

  const handleReset = () => {
    playClick();
    resetTheme();
    onSelectTheme?.(siteDefaultTheme);
  };

  return (
    <div className="space-y-4" data-testid="theme-selector-grid">
      {/* Top Toolbar: Search + Surprise Me + Reset */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            aria-hidden="true"
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 preps-text-secondary pointer-events-none"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search UI styles"
            data-testid="theme-search-input"
            placeholder="Search 16 styles (e.g. Neo-Brutalism, CLI, Zen, Cyberpunk)..."
            className="w-full h-10 pl-9 pr-9 text-sm preps-surface-subcard preps-text-primary placeholder:opacity-60 focus:outline-none"
            style={{ borderRadius: 'var(--radius-input)' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear style search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md preps-text-secondary hover:preps-text-primary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSurpriseMe}
            data-testid="theme-surprise-btn"
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-bold preps-btn-primary whitespace-nowrap shrink-0"
          >
            <Dices className="w-3.5 h-3.5 shrink-0" />
            <span>Surprise Me</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            disabled={activeTheme === siteDefaultTheme}
            data-testid="theme-reset-btn"
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-bold preps-btn-secondary whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset to Default</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div
        role="group"
        aria-label="Filter styles by category"
        className="flex flex-wrap items-center gap-1.5"
      >
        {THEME_CATEGORIES.map((cat) => {
          const isSelected = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                playClick();
                setCategory(cat);
              }}
              aria-pressed={isSelected}
              data-testid={`theme-category-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              className={`px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                isSelected ? 'preps-btn-primary' : 'preps-btn-secondary opacity-85 hover:opacity-100'
              }`}
            >
              <span>{cat}</span>
              <span className="ml-1.5 font-mono text-[11px] opacity-80 tabular-nums">
                {categoryCounts[cat]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Theme Summary Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs preps-text-secondary">
        <p className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              backgroundColor: activeThemeConfig.swatches[1],
              boxShadow: `0 0 0 2px ${activeThemeConfig.swatches[0]}`,
            }}
          />
          <span className="truncate">
            Active:{' '}
            <strong className="font-bold preps-text-primary">{activeThemeConfig.name}</strong> ·{' '}
            {activeThemeConfig.category} · {activeThemeConfig.fontLabel}
          </span>
        </p>
        <span className="font-mono tabular-nums shrink-0">
          Showing {visibleThemes.length} of {THEMES.length}
        </span>
      </div>

      {/* Visual Mini-Preview Cards Grid */}
      {visibleThemes.length === 0 ? (
        <div className="preps-surface-subcard p-8 text-center space-y-2">
          <p className="font-display text-base font-bold preps-text-primary">
            No styles matched &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-xs preps-text-secondary">
            Try clearing your search or switching back to All categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setSearchQuery('');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold preps-btn-secondary mt-2"
          >
            Show All 16 Styles
          </button>
        </div>
      ) : (
        <div
          data-testid="ui-styles-grid"
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            compact ? 'lg:grid-cols-3' : 'xl:grid-cols-3'
          } gap-3.5`}
        >
          {visibleThemes.map((themeItem) => {
            const isActive = activeTheme === themeItem.id;
            const { preview } = themeItem;

            return (
              <button
                key={themeItem.id}
                type="button"
                data-testid={`ui-style-option-${themeItem.id}`}
                aria-pressed={isActive}
                onClick={() => handleSelect(themeItem.id)}
                className="group text-left p-3 transition-all duration-150 focus-visible:outline-none preps-surface-subcard hover:-translate-y-0.5"
                style={{
                  borderColor: isActive ? 'var(--accent-primary)' : 'var(--border-color)',
                  boxShadow: isActive
                    ? '0 0 0 2px var(--accent-primary)'
                    : 'var(--shadow-card)',
                }}
              >
                {/* Authentic Miniature UI Preview Canvas */}
                <div
                  className="h-28 overflow-hidden mb-3 flex flex-col justify-between p-2.5 transition-transform"
                  style={{
                    backgroundColor: preview.canvas,
                    backgroundImage: getPreviewPatternBg(themeItem),
                    backgroundSize: getPreviewPatternSize(themeItem),
                    border: `${preview.borderWidth} solid ${preview.border}`,
                    borderRadius: preview.radius,
                    boxShadow: preview.shadow,
                  }}
                >
                  {/* Mini Top Nav Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0"
                        style={{
                          backgroundColor: preview.accent,
                          borderRadius: preview.radius === '0px' ? '0px' : '999px',
                        }}
                      />
                      <span
                        className="text-[10px] font-bold leading-none tracking-tight"
                        style={{
                          color: preview.text,
                          fontFamily: preview.displayFont,
                        }}
                      >
                        prepskm
                      </span>
                    </div>
                    <span
                      className="px-1.5 py-0.5 text-[8px] font-bold leading-none"
                      style={{
                        backgroundColor: preview.accent,
                        color: themeItem.id === 'neo-brutalism' || themeItem.id === 'retro-pixel-rpg' || themeItem.id === 'cyberpunk-hud' || themeItem.id === 'developer-cli' || themeItem.id === 'luxury-emerald-gold' || themeItem.id === 'esports-hud' ? '#0B0B0B' : '#FFFFFF',
                        borderRadius: preview.radius === '0px' ? '0px' : '4px',
                      }}
                    >
                      Start
                    </span>
                  </div>

                  {/* Mini Hero + PrepsBot Workspace Split */}
                  <div className="grid grid-cols-12 gap-2 items-stretch mt-2 flex-1">
                    {/* Left Mini Hero Typography Specimen */}
                    <div className="col-span-6 flex flex-col justify-between py-0.5">
                      <div>
                        <p
                          className="text-sm font-extrabold leading-none"
                          style={{
                            color: preview.text,
                            fontFamily: preview.displayFont,
                          }}
                        >
                          Aa Rank.
                        </p>
                        <span
                          className="block h-1.5 w-4/5 mt-1.5 opacity-60"
                          style={{
                            backgroundColor: preview.mutedText,
                            borderRadius: preview.radius === '0px' ? '0px' : '2px',
                          }}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span
                          className="h-2.5 w-9"
                          style={{
                            backgroundColor: preview.accent,
                            borderRadius: preview.radius === '0px' ? '0px' : '4px',
                          }}
                        />
                        <span
                          className="h-2.5 w-6"
                          style={{
                            backgroundColor: preview.surface,
                            border: `1px solid ${preview.border}`,
                            borderRadius: preview.radius === '0px' ? '0px' : '4px',
                          }}
                        />
                      </div>
                    </div>

                    {/* Right Mini PrepsBot Workspace Card */}
                    <div
                      className="col-span-6 p-1.5 flex flex-col justify-between"
                      style={{
                        backgroundColor: preview.botCardBg,
                        border: `${preview.borderWidth} solid ${preview.border}`,
                        borderRadius: preview.radius === '0px' ? '0px' : '8px',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="h-2 w-8 opacity-85"
                          style={{
                            backgroundColor:
                              themeItem.id === 'neo-brutalism' ? '#FFD426' : preview.secondaryAccent,
                            borderRadius: preview.radius === '0px' ? '0px' : '3px',
                          }}
                        />
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: preview.accent }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <span
                          className="h-3.5"
                          style={{
                            backgroundColor: preview.surface,
                            border: `1px solid ${preview.border}`,
                            borderRadius: preview.radius === '0px' ? '0px' : '4px',
                          }}
                        />
                        <span
                          className="h-3.5"
                          style={{
                            backgroundColor: preview.surface,
                            border: `1px solid ${preview.border}`,
                            borderRadius: preview.radius === '0px' ? '0px' : '4px',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Theme Title, Active Checkmark & Swatches */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold preps-text-primary truncate">
                      {themeItem.name}
                    </h3>
                    <p className="text-xs preps-text-secondary mt-0.5 line-clamp-1">
                      {themeItem.tagline}
                    </p>
                  </div>
                  {isActive ? (
                    <span
                      data-testid={`theme-active-badge-${themeItem.id}`}
                      className="inline-flex items-center gap-1 text-[11px] font-bold shrink-0"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <div className="flex items-center gap-1 pt-0.5 shrink-0" aria-hidden="true">
                      {themeItem.swatches.map((hex, i) => (
                        <span
                          key={`${themeItem.id}-sw-${i}`}
                          className="w-3 h-3 rounded-full border border-black/25 dark:border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Unboxed Clean Metadata Row */}
                <div
                  className="mt-2 pt-2 flex items-center justify-between gap-2 text-[11px] preps-text-secondary"
                  style={{ borderTop: '1px solid var(--border-color)' }}
                >
                  <span className="truncate">
                    {themeItem.category} · {themeItem.isDark ? 'Dark' : 'Light'}
                  </span>
                  <span className="font-mono text-[10px] truncate opacity-85">
                    {themeItem.id === siteDefaultTheme
                      ? 'Site Default'
                      : themeItem.fontLabel.split('+')[0].trim()}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
