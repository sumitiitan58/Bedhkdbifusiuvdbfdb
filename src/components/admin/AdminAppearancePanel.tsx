import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Loader2,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import { ThemeSelectorGrid } from '../theme/ThemeSelectorGrid';
import { LayoutStyleSelector } from '../theme/LayoutStyleSelector';
import { THEMES, getThemeById, type ThemeId } from '../../config/themes';
import { LAYOUT_STYLES, getLayoutStyleById, type LayoutStyleId } from '../../config/layoutStyles';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { playClick, playSuccess } from '../../utils/soundEffects';

export function AdminAppearancePanel() {
  const { firebaseUser } = useAuth();
  const {
    activeTheme,
    activeThemeConfig,
    layoutStyle,
    activeLayoutConfig,
    siteDefaultTheme,
    siteDefaultLayoutStyle,
    savingSiteDefaults,
    saveSiteAppearanceDefaults,
    resetTheme,
    resetLayoutStyle,
  } = useTheme();

  const [pickTheme, setPickTheme] = useState<ThemeId>(siteDefaultTheme);
  const [pickLayout, setPickLayout] = useState<LayoutStyleId>(siteDefaultLayoutStyle);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setPickTheme(siteDefaultTheme);
  }, [siteDefaultTheme]);

  useEffect(() => {
    setPickLayout(siteDefaultLayoutStyle);
  }, [siteDefaultLayoutStyle]);

  const hasUnsavedPreview =
    activeTheme !== siteDefaultTheme || layoutStyle !== siteDefaultLayoutStyle;

  const publishDefaults = async (targetTheme: ThemeId, targetLayout: LayoutStyleId) => {
    playClick();
    setStatusMsg(null);
    try {
      await saveSiteAppearanceDefaults(targetTheme, targetLayout, firebaseUser?.email ?? undefined);
      playSuccess();
      setStatusMsg({
        type: 'ok',
        text: `Published global default for everyone: ${getThemeById(targetTheme).name} theme + ${getLayoutStyleById(targetLayout).name} navigation.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error
            ? `Could not publish site defaults: ${err.message}`
            : 'Could not publish site defaults.',
      });
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-appearance-panel">
      {/* Live Global Default Control Card */}
      <ReusableCard className="space-y-4 ring-1 ring-[var(--accent-primary)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <p className="text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-accent flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Global Control · Synced to All Students</span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold preps-text-primary">
              Theme &amp; Navigation Defaults for Everyone
            </h2>
            <p className="text-xs sm:text-sm preps-text-secondary max-w-2xl">
              Only Admin controls the platform theme and navigation shell. Preview any combination below and publish it live so every student &amp; guest sees your chosen experience automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasUnsavedPreview && (
              <ReusableButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  playClick();
                  resetTheme();
                  resetLayoutStyle();
                  setStatusMsg(null);
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Revert Preview
              </ReusableButton>
            )}
            <ReusableButton
              size="sm"
              disabled={savingSiteDefaults}
              onClick={() => void publishDefaults(activeTheme, layoutStyle)}
              data-testid="admin-publish-active-appearance"
            >
              {savingSiteDefaults ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {savingSiteDefaults
                ? 'Publishing...'
                : 'Publish Active Preview for Everyone'}
            </ReusableButton>
          </div>
        </div>

        {/* Status Banner */}
        {statusMsg && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 border ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {statusMsg.text}
            </span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-xs font-bold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Live Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl p-3.5 preps-surface-subcard flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider preps-text-secondary">
                Live Global Default (All Users)
              </p>
              <p className="font-display text-sm font-bold preps-text-primary mt-0.5">
                {getThemeById(siteDefaultTheme).name} · {getLayoutStyleById(siteDefaultLayoutStyle).name}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
              Live
            </span>
          </div>

          <div className="rounded-xl p-3.5 preps-surface-subcard flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider preps-text-secondary">
                Your Current Admin Preview
              </p>
              <p className="font-display text-sm font-bold preps-text-primary mt-0.5">
                {activeThemeConfig.name} · {activeLayoutConfig.name}
              </p>
            </div>
            {hasUnsavedPreview ? (
              <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                Unpublished
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 shrink-0">
                Synced
              </span>
            )}
          </div>
        </div>

        {/* Direct Dropdown Picker + Save */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-1">
          <label className="sm:col-span-5 space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider preps-text-secondary">
              Default Site Theme (16 Styles)
            </span>
            <select
              value={pickTheme}
              onChange={(e) => setPickTheme(e.target.value as ThemeId)}
              aria-label="Admin default site theme"
              className="w-full h-10 px-3 text-xs font-semibold preps-surface-subcard preps-text-primary focus:outline-none"
              style={{ borderRadius: 'var(--radius-input)' }}
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.isDark ? 'Dark' : 'Light'})
                </option>
              ))}
            </select>
          </label>

          <label className="sm:col-span-4 space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider preps-text-secondary">
              Default Navigation Shell (8 Styles)
            </span>
            <select
              value={pickLayout}
              onChange={(e) => setPickLayout(e.target.value as LayoutStyleId)}
              aria-label="Admin default navigation layout"
              className="w-full h-10 px-3 text-xs font-semibold preps-surface-subcard preps-text-primary focus:outline-none"
              style={{ borderRadius: 'var(--radius-input)' }}
            >
              {LAYOUT_STYLES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-3">
            <ReusableButton
              variant="secondary"
              size="sm"
              className="w-full h-10"
              disabled={savingSiteDefaults}
              onClick={() => void publishDefaults(pickTheme, pickLayout)}
            >
              {savingSiteDefaults ? 'Saving...' : 'Save Selected Default'}
            </ReusableButton>
          </div>
        </div>
      </ReusableCard>

      {/* Navigation Shell Selector (Live Preview) */}
      <ReusableCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 preps-text-accent" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider preps-text-accent">
            Step 1 · Navigation &amp; Shell Layout
          </span>
        </div>
        <LayoutStyleSelector />
      </ReusableCard>

      {/* 16 Visual Themes Selector (Live Preview) */}
      <ReusableCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 preps-text-accent" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider preps-text-accent">
            Step 2 · Full-Site Visual Theme (16 Styles)
          </span>
        </div>
        <ThemeSelectorGrid />
      </ReusableCard>
    </div>
  );
}
