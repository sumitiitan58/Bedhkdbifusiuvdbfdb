import { useState } from 'react';
import {
  BookOpenText,
  Check,
  Globe,
  Moon,
  Palette,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ThemeSelectorGrid } from '../theme/ThemeSelectorGrid';
import { LayoutStyleSelector } from '../theme/LayoutStyleSelector';
import { useTheme } from '../../context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../context/LanguageContext';
import {
  isSoundEnabled,
  playClick,
  playToggle,
  setSoundEnabled,
} from '../../utils/soundEffects';
import type { ThemeMode } from '../../types';

export function ProfileSettingsPanel() {
  const {
    theme,
    setTheme,
    activeThemeConfig,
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

  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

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
      {/* SECTION 0: 8 SWITCHABLE UI SHELL & NAVIGATION LAYOUT STYLES */}
      <ReusableCard>
        <LayoutStyleSelector />
      </ReusableCard>

      {/* SECTION 1: 16 STUDENT VISUAL THEMES (Distinct Color Palette per Theme) */}
      <ReusableCard className="space-y-5">
        <div
          className="space-y-1 pb-4"
          style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}
        >
          <p className="text-xs font-bold preps-text-accent flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5" />
            <span>Appearance · 16 Distinct Color Palettes</span>
          </p>
          <h2 className="font-display text-2xl font-bold preps-text-primary">
            Choose Your Theme &amp; Color Palette
          </h2>
          <p className="text-sm preps-text-secondary">
            Active style:{' '}
            <strong className="font-semibold preps-text-primary">
              {activeThemeConfig.name}
            </strong>{' '}
            · Each theme applies a unique color palette, typography, and surface geometry across every page.
          </p>
        </div>

        <ThemeSelectorGrid />
      </ReusableCard>

      {/* SECTION 2: QUICK THEME MODE & READING PREFERENCES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ReusableCard className="lg:col-span-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold preps-text-primary">
              Theme Mode &amp; Eye Comfort
            </h2>
            <p className="text-xs preps-text-secondary mt-0.5">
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
                  className={`flex flex-col items-start gap-1.5 p-3 text-left transition-all ${
                    active ? 'preps-btn-primary' : 'preps-btn-secondary'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold whitespace-nowrap">{mode.label}</span>
                  <span className="text-[11px] leading-tight opacity-80">{mode.detail}</span>
                </button>
              );
            })}
          </div>

          {/* Toggle Rows */}
          <div className="divide-y pt-1" style={{ borderColor: 'var(--border-color)' }}>
            {/* Paper E-Ink Eye-Care */}
            <div className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                  <BookOpenText className="w-4 h-4 preps-text-accent shrink-0" />
                  <span>Warm Paper Eye-Care Filter</span>
                </p>
                <p className="text-xs preps-text-secondary mt-0.5">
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
                className={`px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  paperEyeCare ? 'preps-btn-primary' : 'preps-btn-secondary'
                }`}
              >
                {paperEyeCare ? 'Enabled' : 'Off'}
              </button>
            </div>

            {/* Lite Low-Data Mode */}
            <div
              className="py-3 flex items-center justify-between gap-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                  <Zap className="w-4 h-4 preps-text-accent shrink-0" />
                  <span>Lite Performance Mode</span>
                </p>
                <p className="text-xs preps-text-secondary mt-0.5">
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
                className={`px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  liteMode ? 'preps-btn-primary' : 'preps-btn-secondary'
                }`}
              >
                {liteMode ? 'Enabled' : 'Off'}
              </button>
            </div>

            {/* UI & Exam Sound Effects */}
            <div
              className="pt-3 flex items-center justify-between gap-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                  {soundOn ? (
                    <Volume2 className="w-4 h-4 preps-text-accent shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 preps-text-secondary shrink-0" />
                  )}
                  <span>UI &amp; Exam Sound Effects</span>
                </p>
                <p className="text-xs preps-text-secondary mt-0.5">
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
                className={`px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  soundOn ? 'preps-btn-primary' : 'preps-btn-secondary'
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
              <h2 className="font-display text-lg font-bold preps-text-primary flex items-center gap-2">
                <Globe className="w-4 h-4 preps-text-accent" />
                <span>Interface Language</span>
              </h2>
              <p className="text-xs preps-text-secondary mt-0.5">
                Current:{' '}
                <strong className="font-semibold preps-text-primary">
                  {currentLanguageMeta.nativeLabel} ({currentLanguageMeta.label})
                </strong>
              </p>
            </div>
            <span className="font-mono text-xs font-bold uppercase preps-text-secondary">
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
                  className={`flex items-center justify-between gap-2 px-3.5 py-3 text-left transition-all ${
                    selected ? 'preps-btn-primary' : 'preps-btn-secondary'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{opt.nativeLabel}</p>
                    <p className="text-[11px] truncate opacity-80">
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
