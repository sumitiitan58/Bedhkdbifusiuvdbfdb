import { useMemo, useState } from 'react';
import {
  BookOpenText,
  Check,
  Globe,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { useTheme } from '../../context/ThemeProvider';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../context/LanguageContext';
import {
  DEFAULT_UI_STYLE_ID,
  UI_STYLES,
  filterUiStylesByCategory,
  type UiStyleFilter,
  type UiStylePreset,
} from '../../utils/uiStyles';
import {
  isSoundEnabled,
  playClick,
  playSuccess,
  playToggle,
  setSoundEnabled,
} from '../../utils/soundEffects';
import type { ThemeMode } from '../../types';

function getMiniPreviewPattern(preset: UiStylePreset): string {
  const { pattern, border } = preset.preview;
  if (pattern === 'grid') {
    return `linear-gradient(${border} 1px, transparent 1px), linear-gradient(90deg, ${border} 1px, transparent 1px)`;
  }
  if (pattern === 'dots') {
    return `radial-gradient(${border} 1px, transparent 1px)`;
  }
  if (pattern === 'lined') {
    return `linear-gradient(${border} 1px, transparent 1px)`;
  }
  return 'none';
}

function getMiniPreviewPatternSize(preset: UiStylePreset): string {
  if (preset.preview.pattern === 'grid') return '14px 14px, 14px 14px';
  if (preset.preview.pattern === 'dots') return '10px 10px';
  if (preset.preview.pattern === 'lined') return '100% 10px';
  return 'auto';
}

export function ProfileSettingsPanel() {
  const {
    theme,
    setTheme,
    uiStyle,
    uiStylePreset,
    setUiStyle,
    resetUiStyle,
    liteMode,
    toggleLiteMode,
  } = useTheme();
  const {
    lang,
    setLang,
    currentLanguageMeta,
    paperEyeCare,
    togglePaperEyeCare,
  } = useLanguage();

  const [styleFilter, setStyleFilter] = useState<UiStyleFilter>('all');
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  const visibleStyles = useMemo(
    () => filterUiStylesByCategory(styleFilter),
    [styleFilter]
  );

  const darkCount = useMemo(
    () => UI_STYLES.filter((s) => s.isDark).length,
    []
  );
  const lightCount = UI_STYLES.length - darkCount;

  const quickModes: Array<{
    id: ThemeMode;
    label: string;
    detail: string;
    icon: typeof Moon;
  }> = [
    { id: 'dark', label: 'Dark Mode', detail: 'Low-glare night study', icon: Moon },
    { id: 'light', label: 'Light Mode', detail: 'Crisp daytime clarity', icon: Sun },
    { id: 'sepia', label: 'Sepia Mode', detail: 'Warm book-paper tone', icon: BookOpenText },
  ];

  return (
    <div className="space-y-6" data-testid="profile-settings-panel">
      {/* SECTION 1: 10 STUDENT UI STYLES */}
      <ReusableCard className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5" />
              <span>Workspace Appearance</span>
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Choose Your UI Style (10 Themes)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Active style:{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {uiStylePreset.name}
              </strong>{' '}
              · {uiStylePreset.fontLabel} · Saved automatically on this device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Filter Control */}
            <div
              role="group"
              aria-label="Filter UI styles"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800"
            >
              {(
                [
                  { id: 'all', label: `All (${UI_STYLES.length})` },
                  { id: 'dark', label: `Dark (${darkCount})` },
                  { id: 'light', label: `Light (${lightCount})` },
                ] as Array<{ id: UiStyleFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    playClick();
                    setStyleFilter(tab.id);
                  }}
                  aria-pressed={styleFilter === tab.id}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    styleFilter === tab.id
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {uiStyle !== DEFAULT_UI_STYLE_ID && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  resetUiStyle();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#2563EB] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
            )}
          </div>
        </div>

        {/* 10 Interactive UI Style Cards */}
        <div
          data-testid="ui-styles-grid"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {visibleStyles.map((preset) => {
            const isActive = uiStyle === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`ui-style-option-${preset.id}`}
                aria-pressed={isActive}
                onClick={() => {
                  playSuccess();
                  setUiStyle(preset.id);
                }}
                className={`group text-left rounded-2xl border p-3.5 transition-all duration-150 focus-visible:outline-none ${
                  isActive
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30 bg-[#2563EB]/[0.06] dark:bg-[#2563EB]/[0.14]'
                    : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/40 hover:border-[#2563EB]/55 hover:-translate-y-0.5'
                }`}
              >
                {/* Live Miniature UI Canvas Preview */}
                <div
                  className="h-24 rounded-xl border overflow-hidden mb-3 flex flex-col justify-between p-2.5 transition-transform"
                  style={{
                    backgroundColor: preset.preview.canvas,
                    backgroundImage: getMiniPreviewPattern(preset),
                    backgroundSize: getMiniPreviewPatternSize(preset),
                    borderColor: preset.preview.border,
                  }}
                >
                  {/* Mini Top Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: preset.preview.accent }}
                      />
                      <span
                        className="h-2 w-12 rounded-sm opacity-80"
                        style={{ backgroundColor: preset.preview.text }}
                      />
                    </div>
                    <span
                      className="h-2 w-6 rounded-sm"
                      style={{ backgroundColor: preset.preview.secondaryAccent }}
                    />
                  </div>

                  {/* Mini Sidebar + Content Preview */}
                  <div className="grid grid-cols-12 gap-2 items-end mt-2">
                    <div
                      className="col-span-3 h-11 rounded-md border p-1 space-y-1"
                      style={{
                        backgroundColor: preset.preview.sidebar,
                        borderColor: preset.preview.border,
                      }}
                    >
                      <span
                        className="block h-1.5 w-full rounded-sm opacity-90"
                        style={{ backgroundColor: preset.preview.accent }}
                      />
                      <span
                        className="block h-1.5 w-3/4 rounded-sm opacity-40"
                        style={{ backgroundColor: preset.preview.mutedText }}
                      />
                      <span
                        className="block h-1.5 w-2/3 rounded-sm opacity-35"
                        style={{ backgroundColor: preset.preview.mutedText }}
                      />
                    </div>
                    <div
                      className="col-span-9 h-11 rounded-md border p-1.5 flex flex-col justify-between"
                      style={{
                        backgroundColor: preset.preview.surface,
                        borderColor: preset.preview.border,
                      }}
                    >
                      <span
                        className="block h-2 w-3/4 rounded-sm opacity-85"
                        style={{ backgroundColor: preset.preview.text }}
                      />
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-10 rounded-sm"
                          style={{ backgroundColor: preset.preview.accent }}
                        />
                        <span
                          className="h-2.5 w-7 rounded-sm opacity-75"
                          style={{ backgroundColor: preset.preview.secondaryAccent }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Title, Active State & Clean Unboxed Metadata */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {preset.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {preset.description}
                    </p>
                  </div>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] dark:text-[#38BDF8] shrink-0">
                      <Check className="w-4 h-4" />
                      <span>Active</span>
                    </span>
                  )}
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    {preset.isDark ? 'Dark' : preset.baseMode === 'sepia' ? 'Sepia' : 'Light'} ·{' '}
                    {preset.fontLabel}
                  </span>
                  {preset.isDefault && (
                    <span className="font-semibold text-[#EA580C] dark:text-[#FF7A00] shrink-0">
                      Default
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </ReusableCard>

      {/* SECTION 2: QUICK THEME MODE & READING PREFERENCES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ReusableCard className="lg:col-span-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Theme Mode &amp; Eye Comfort
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Quickly switch between Dark, Light, or Sepia modes, or fine-tune reading comfort.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Quick theme mode">
            {quickModes.map((mode) => {
              const Icon = mode.icon;
              const active = theme === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-testid={`quick-theme-${mode.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    playClick();
                    setTheme(mode.id);
                  }}
                  className={`flex flex-col items-start gap-1.5 p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-white/70 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-[#2563EB]/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold whitespace-nowrap">{mode.label}</span>
                  <span
                    className={`text-[11px] leading-tight ${
                      active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {mode.detail}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Toggle Rows */}
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 pt-1">
            {/* Paper E-Ink Eye-Care */}
            <div className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BookOpenText className="w-4 h-4 text-[#EA580C] dark:text-[#FF7A00] shrink-0" />
                  <span>Warm Paper Eye-Care Filter</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Softens glare across notes &amp; mocks during marathon late-night sessions
                </p>
              </div>
              <button
                type="button"
                data-testid="toggle-eyecare-mode"
                aria-pressed={paperEyeCare}
                onClick={() => {
                  playToggle(!paperEyeCare);
                  togglePaperEyeCare();
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                  paperEyeCare
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {paperEyeCare ? 'Enabled' : 'Off'}
              </button>
            </div>

            {/* Lite Low-Data Mode */}
            <div className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8] shrink-0" />
                  <span>Lite Performance Mode</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hides decorative grids &amp; background textures for ultra-fast low-end devices
                </p>
              </div>
              <button
                type="button"
                data-testid="toggle-lite-mode"
                aria-pressed={liteMode}
                onClick={() => {
                  playToggle(!liteMode);
                  toggleLiteMode();
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                  liteMode
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {liteMode ? 'Enabled' : 'Off'}
              </button>
            </div>

            {/* UI & Exam Sound Effects */}
            <div className="pt-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {soundOn ? (
                    <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span>UI &amp; Exam Sound Effects</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tactile clicks, completion chimes, and CBT countdown alerts
                </p>
              </div>
              <button
                type="button"
                data-testid="toggle-sound-fx"
                aria-pressed={soundOn}
                onClick={() => {
                  const next = !soundOn;
                  setSoundEnabled(next);
                  setSoundOn(next);
                  if (next) playToggle(true);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                  soundOn
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {soundOn ? 'Sound On' : 'Muted'}
              </button>
            </div>
          </div>
        </ReusableCard>

        {/* SECTION 3: INTERFACE LANGUAGE (ALL 8 LANGUAGES) */}
        <ReusableCard className="lg:col-span-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
                <span>Interface Language</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Current:{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {currentLanguageMeta.nativeLabel} ({currentLanguageMeta.label})
                </strong>
              </p>
            </div>
            <span className="font-mono text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              {lang}
            </span>
          </div>

          <div
            data-testid="language-selector-grid"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            {SUPPORTED_LANGUAGES.map((opt) => {
              const selected = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  data-testid={`lang-option-${opt.code}`}
                  aria-pressed={selected}
                  onClick={() => {
                    playClick();
                    setLang(opt.code);
                  }}
                  className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-white/70 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-[#2563EB]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{opt.nativeLabel}</p>
                    <p
                      className={`text-[11px] truncate ${
                        selected ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.label} · {opt.region}
                    </p>
                  </div>
                  {selected ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <span className="font-mono text-[11px] uppercase opacity-65 shrink-0">
                      {opt.code}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </ReusableCard>
      </div>
    </div>
  );
}
