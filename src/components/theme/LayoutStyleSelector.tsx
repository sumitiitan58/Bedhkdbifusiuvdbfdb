import { Check, LayoutTemplate, RotateCcw } from 'lucide-react';
import {
  LAYOUT_STYLES,
  type LayoutStyleDefinition,
  type LayoutStyleId,
} from '../../config/layoutStyles';
import { useTheme } from '../../context/ThemeContext';
import { playClick } from '../../utils/soundEffects';

function LayoutWireframe({ style, active }: { style: LayoutStyleDefinition; active: boolean }) {
  const accent = active ? 'var(--accent-primary)' : 'var(--accent-secondary)';
  const mutedLine = 'var(--border-color)';

  return (
    <div
      className="relative h-24 w-full overflow-hidden p-2 flex flex-col gap-1.5"
      style={{
        backgroundColor: 'var(--bg-page)',
        borderRadius: 'calc(var(--radius-card) * 0.55)',
        border: '1px solid var(--border-color)',
      }}
      aria-hidden="true"
    >
      {/* Top Navbar Wireframe */}
      <div
        className={`flex items-center justify-between px-2 shrink-0 ${
          style.headerVariant === 'floating-pill'
            ? 'mx-2 rounded-full h-3.5'
            : style.headerVariant === 'compact'
              ? 'rounded-sm h-2.5'
              : 'rounded h-3.5'
        }`}
        style={{
          backgroundColor: 'var(--surface-card)',
          border: `1px solid ${active ? accent : mutedLine}`,
        }}
      >
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
          <span className="w-6 h-1 rounded-full opacity-40" style={{ backgroundColor: 'var(--text-primary)' }} />
        </div>
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-1 rounded-full opacity-35" style={{ backgroundColor: 'var(--text-primary)' }} />
          <span className="w-4 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
        </div>
      </div>

      {/* Optional Top Tools Ribbon */}
      {style.showTopRibbon && (
        <div className="flex items-center gap-1 px-1 shrink-0">
          {[0, 1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className="h-1.5 flex-1 rounded-full"
              style={{
                backgroundColor: idx === 0 ? accent : 'var(--surface-elevated)',
                opacity: idx === 0 ? 0.95 : 0.7,
              }}
            />
          ))}
        </div>
      )}

      {/* Body Canvas + Optional Sidebar */}
      <div
        className={`flex-1 flex gap-1.5 min-h-0 ${
          style.sidebarPosition === 'right' ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {style.sidebarPosition !== 'none' && (
          <div
            className={`h-full rounded p-1 flex flex-col gap-1 shrink-0 ${
              style.sidebarMode === 'expanded' ? 'w-12' : 'w-5 items-center'
            }`}
            style={{
              backgroundColor: 'var(--surface-card)',
              border: `1px solid ${active ? accent : mutedLine}`,
            }}
          >
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={style.sidebarMode === 'expanded' ? 'h-1.5 w-full rounded-sm' : 'h-2 w-2 rounded-sm'}
                style={{
                  backgroundColor: idx === 0 ? accent : 'var(--text-secondary)',
                  opacity: idx === 0 ? 1 : 0.35,
                }}
              />
            ))}
          </div>
        )}

        {/* Main Content Grid */}
        <div className="flex-1 grid grid-cols-12 gap-1.5 min-h-0">
          <div
            className="col-span-7 rounded p-1.5 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--surface-card)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div className="space-y-1">
              <span className="block h-1.5 w-3/4 rounded-full" style={{ backgroundColor: 'var(--text-primary)', opacity: 0.7 }} />
              <span className="block h-1 w-1/2 rounded-full" style={{ backgroundColor: 'var(--text-secondary)', opacity: 0.45 }} />
            </div>
            <span className="block h-2 w-8 rounded-sm" style={{ backgroundColor: accent }} />
          </div>
          <div
            className="col-span-5 rounded p-1.5 flex flex-col gap-1"
            style={{
              backgroundColor: 'var(--surface-card)',
              border: '1px solid var(--border-color)',
            }}
          >
            <span className="block h-1.5 w-full rounded-sm" style={{ backgroundColor: accent, opacity: 0.7 }} />
            <span className="block h-1.5 w-4/5 rounded-sm opacity-35" style={{ backgroundColor: 'var(--text-secondary)' }} />
            <span className="block h-1.5 w-3/5 rounded-sm opacity-25" style={{ backgroundColor: 'var(--text-secondary)' }} />
          </div>
        </div>
      </div>

      {/* Optional Floating Bottom Dock */}
      {style.showBottomDock && (
        <div
          className="mx-auto px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0"
          style={{
            backgroundColor: 'var(--surface-card)',
            border: `1px solid ${active ? accent : mutedLine}`,
          }}
        >
          {[0, 1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: idx === 1 ? accent : 'var(--text-secondary)',
                opacity: idx === 1 ? 1 : 0.45,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function LayoutStyleSelector() {
  const {
    layoutStyle,
    activeLayoutConfig,
    siteDefaultLayoutStyle,
    setLayoutStyle,
    resetLayoutStyle,
  } = useTheme();

  const handleSelect = (id: LayoutStyleId) => {
    playClick();
    setLayoutStyle(id);
  };

  return (
    <section
      data-testid="layout-style-selector"
      className="space-y-4"
      aria-label="8 UI Shell Layout Styles"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-accent">
            <LayoutTemplate className="w-3.5 h-3.5" />
            8 Navigation &amp; UI Shell Styles
          </p>
          <h3 className="font-display text-lg font-extrabold preps-text-primary mt-0.5">
            Active Shell: {activeLayoutConfig.name}
          </h3>
          <p className="text-xs preps-text-secondary">
            Move your sidebar left or right, switch to a top command bar, floating bottom dock, wide sidebar, or minimal focus mode.
          </p>
        </div>

        {layoutStyle !== siteDefaultLayoutStyle && (
          <button
            type="button"
            onClick={() => {
              playClick();
              resetLayoutStyle();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold preps-btn-secondary"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Layout
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {LAYOUT_STYLES.map((style) => {
          const active = layoutStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              data-testid={`layout-style-option-${style.id}`}
              aria-pressed={active}
              onClick={() => handleSelect(style.id)}
              className="group text-left p-3 transition-all duration-150 preps-surface-card hover:preps-surface-card-interactive"
              style={{
                borderColor: active ? 'var(--accent-primary)' : 'var(--border-color)',
                boxShadow: active
                  ? '0 0 0 2px var(--accent-primary), var(--shadow-card)'
                  : 'var(--shadow-card)',
              }}
            >
              <LayoutWireframe style={style} active={active} />

              <div className="mt-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-display text-sm font-bold preps-text-primary truncate">
                      {style.name}
                    </p>
                    {style.id === siteDefaultLayoutStyle && (
                      <span className="font-mono text-[10px] font-bold preps-text-accent shrink-0">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] preps-text-secondary line-clamp-2 mt-0.5 leading-snug">
                    {style.tagline}
                  </p>
                </div>
                {active && (
                  <span
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--text-on-accent)',
                    }}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
