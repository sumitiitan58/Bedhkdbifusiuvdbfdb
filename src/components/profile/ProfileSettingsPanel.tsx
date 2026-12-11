import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenText,
  Check,
  Globe,
  GraduationCap,
  Maximize2,
  Moon,
  Palette,
  PanelLeftClose,
  RotateCcw,
  ShieldCheck,
  Sun,
  Type,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ClassSubClassPicker } from '../ClassSubClassPicker';
import { ThemeSelectorGrid } from '../theme/ThemeSelectorGrid';
import { LayoutStyleSelector } from '../theme/LayoutStyleSelector';
import { THEMES, getThemeById, type ThemeId } from '../../config/themes';
import { LAYOUT_STYLES, getLayoutStyleById, type LayoutStyleId } from '../../config/layoutStyles';
import { useTheme } from '../../context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { usePlatformData } from '../../context/PlatformDataContext';
import { usePrepskm2 } from '../../context/Prepskm2Context';
import {
  isSoundEnabled,
  playClick,
  playSuccess,
  playToggle,
  setSoundEnabled,
} from '../../utils/soundEffects';
import type { StudentCohortId, ThemeMode } from '../../types';

type FontScaleOption = 'compact' | 'standard' | 'large';

const FONT_SCALE_STORAGE_KEY = 'prepskm_font_scale';
const FONT_SCALE_VALUES: Record<FontScaleOption, string> = {
  compact: '94%',
  standard: '100%',
  large: '106%',
};

function readStoredFontScale(): FontScaleOption {
  if (typeof window === 'undefined') return 'standard';
  const raw = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
  if (raw === 'compact' || raw === 'standard' || raw === 'large') return raw;
  return 'standard';
}

const SETTINGS_ANCHORS: Array<{ id: string; label: string; adminOnly?: boolean }> = [
  { id: 'settings-track', label: 'Exam Track' },
  { id: 'settings-themes', label: '16 Themes', adminOnly: true },
  { id: 'settings-layouts', label: '8 UI Layouts', adminOnly: true },
  { id: 'settings-display', label: 'Display & Comfort' },
  { id: 'settings-focus', label: 'Focus & Audio' },
  { id: 'settings-language', label: 'Language' },
  { id: 'settings-reset', label: 'Reset' },
];

export function ProfileSettingsPanel() {
  const {
    theme,
    setTheme,
    activeTheme,
    activeThemeConfig,
    layoutStyle,
    siteDefaultTheme,
    siteDefaultLayoutStyle,
    savingSiteDefaults,
    saveSiteAppearanceDefaults,
    resetTheme,
    resetLayoutStyle,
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
  const { cohortId, selectCohort, isAdmin, firebaseUser } = useAuth();
  const { allCohorts } = usePlatformData();
  const { setZenMode, sidebarCollapsed, toggleSidebarCollapsed } = usePrepskm2();

  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [fontScale, setFontScale] = useState<FontScaleOption>(() => readStoredFontScale());
  const [savingTrack, setSavingTrack] = useState(false);
  const [settingsToast, setSettingsToast] = useState<string | null>(null);
  const [adminPickTheme, setAdminPickTheme] = useState<ThemeId>(siteDefaultTheme);
  const [adminPickLayout, setAdminPickLayout] = useState<LayoutStyleId>(siteDefaultLayoutStyle);

  useEffect(() => {
    setAdminPickTheme(siteDefaultTheme);
  }, [siteDefaultTheme]);

  useEffect(() => {
    setAdminPickLayout(siteDefaultLayoutStyle);
  }, [siteDefaultLayoutStyle]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.style.fontSize = FONT_SCALE_VALUES[fontScale];
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, fontScale);
    }
  }, [fontScale]);

  const siteDefaultThemeName = getThemeById(siteDefaultTheme).name;
  const siteDefaultLayoutName = getLayoutStyleById(siteDefaultLayoutStyle).name;

  const handleSaveAdminGlobalDefaults = async (targetTheme: ThemeId, targetLayout: LayoutStyleId) => {
    playClick();
    try {
      await saveSiteAppearanceDefaults(targetTheme, targetLayout, firebaseUser?.email ?? undefined);
      playSuccess();
      setSettingsToast(
        `Saved global site default in Firebase: ${getThemeById(targetTheme).name} · ${getLayoutStyleById(targetLayout).name}. All new & non-custom visitors will see this style.`
      );
    } catch (err) {
      setSettingsToast(
        err instanceof Error
          ? `Could not save global default: ${err.message}`
          : 'Could not save global default to Firebase.'
      );
    }
  };

  const activeCohortLabel =
    allCohorts.find((c) => c.id === cohortId)?.label ?? cohortId;

  const handleCohortSwitch = async (nextId: StudentCohortId) => {
    if (nextId === cohortId) return;
    setSavingTrack(true);
    try {
      await selectCohort(nextId);
      playSuccess();
      const label = allCohorts.find((c) => c.id === nextId)?.label ?? nextId;
      setSettingsToast(`Active study track switched to ${label}.`);
    } finally {
      setSavingTrack(false);
    }
  };

  const handleResetAllPreferences = () => {
    playSuccess();
    if (isAdmin) {
      resetTheme();
      resetLayoutStyle();
    }
    setLang('en');
    setFontScale('standard');
    setSoundEnabled(true);
    setSoundOn(true);
    if (paperEyeCare) togglePaperEyeCare();
    if (liteMode) toggleLiteMode();
    setSettingsToast(
      isAdmin
        ? `All preferences reset to site defaults (${siteDefaultThemeName} · ${siteDefaultLayoutName} · English).`
        : 'Display comfort, audio, and language reset to defaults (Standard text · English).'
    );
  };

  const quickModes: Array<{
    id: ThemeMode;
    label: string;
    detail: string;
    icon: typeof Moon;
  }> = [
    { id: 'light', label: 'Light', detail: 'Daylight', icon: Sun },
    { id: 'dark', label: 'Dark', detail: 'Night study', icon: Moon },
    { id: 'sepia', label: 'Sepia', detail: 'Book paper', icon: BookOpenText },
  ];

  const fontScaleOptions: Array<{
    id: FontScaleOption;
    label: string;
    sample: string;
  }> = [
    { id: 'compact', label: 'Compact', sample: '94%' },
    { id: 'standard', label: 'Standard', sample: '100%' },
    { id: 'large', label: 'Large', sample: '106%' },
  ];

  return (
    <div className="space-y-6 min-w-0" data-testid="profile-settings-panel">
      {/* Quick A–Z Jump Strip (Mobile & Desktop Friendly) */}
      <nav
        aria-label="Settings quick jump"
        className="flex flex-wrap items-center gap-1.5"
      >
        {SETTINGS_ANCHORS.filter((item) => !item.adminOnly || isAdmin).map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            onClick={() => playClick()}
            className="px-3 py-1.5 text-xs font-bold preps-btn-secondary whitespace-nowrap"
          >
            {item.label}
          </a>
        ))}
        {isAdmin && (
          <Link
            to="/admin"
            onClick={() => playClick()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold preps-btn-primary whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Admin Console
          </Link>
        )}
      </nav>

      {settingsToast && (
        <div
          role="status"
          data-testid="settings-status-banner"
          className="px-4 py-3 text-xs sm:text-sm font-semibold preps-surface-subcard flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--accent-primary)' }}
        >
          <span className="preps-text-primary">{settingsToast}</span>
          <button
            type="button"
            onClick={() => setSettingsToast(null)}
            className="text-xs font-bold preps-text-accent shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION A: ACTIVE EXAM / CLASS TRACK */}
      <section id="settings-track" className="scroll-mt-24">
        <ReusableCard className="space-y-4">
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3"
            style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}
          >
            <div className="min-w-0">
              <p className="text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-accent flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                <span>Exam &amp; Class Track</span>
              </p>
              <h2 className="font-display text-xl font-bold preps-text-primary mt-0.5">
                Active Target: {activeCohortLabel}
              </h2>
              <p className="text-xs preps-text-secondary mt-0.5">
                Switching your track updates Study Materials, Chapter DPPs, and CBT Mocks everywhere.
              </p>
            </div>
            {savingTrack && (
              <span className="text-xs font-mono font-bold preps-text-accent shrink-0">
                Syncing...
              </span>
            )}
          </div>

          <ClassSubClassPicker
            selectedCohortId={cohortId}
            onSelect={(id) => {
              void handleCohortSwitch(id);
            }}
          />
        </ReusableCard>
      </section>

      {/* ADMIN-ONLY GLOBAL SITE DEFAULT CONTROLLER (Synced in Firebase Firestore) */}
      {isAdmin && (
        <section id="settings-admin-defaults" className="scroll-mt-24">
          <ReusableCard
            data-testid="admin-site-defaults-card"
            className="space-y-4 ring-1 ring-[var(--accent-primary)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-accent flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin Global Default · Live Firebase Sync</span>
                </p>
                <h2 className="font-display text-lg sm:text-xl font-bold preps-text-primary mt-0.5">
                  Set Site-Wide Default Theme &amp; Layout for Everyone
                </h2>
                <p className="text-xs preps-text-secondary mt-0.5">
                  Current global default:{' '}
                  <strong className="font-semibold preps-text-primary">
                    {siteDefaultThemeName}
                  </strong>{' '}
                  ·{' '}
                  <strong className="font-semibold preps-text-primary">
                    {siteDefaultLayoutName}
                  </strong>
                  . Every student gets this look automatically unless they choose their own.
                </p>
              </div>
              <button
                type="button"
                disabled={savingSiteDefaults}
                onClick={() => void handleSaveAdminGlobalDefaults(activeTheme, layoutStyle)}
                data-testid="admin-use-active-as-default"
                className="px-3.5 py-2 text-xs font-bold preps-btn-primary whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {savingSiteDefaults ? 'Saving...' : 'Set Active Style as Site Default'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <label className="sm:col-span-5 space-y-1">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider preps-text-secondary">
                  Default Theme (16 Styles)
                </span>
                <select
                  value={adminPickTheme}
                  onChange={(e) => setAdminPickTheme(e.target.value as ThemeId)}
                  aria-label="Global default theme"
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
                  Default UI Shell (8 Styles)
                </span>
                <select
                  value={adminPickLayout}
                  onChange={(e) => setAdminPickLayout(e.target.value as LayoutStyleId)}
                  aria-label="Global default layout style"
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
                <button
                  type="button"
                  disabled={savingSiteDefaults}
                  onClick={() => void handleSaveAdminGlobalDefaults(adminPickTheme, adminPickLayout)}
                  data-testid="admin-save-site-defaults"
                  className="w-full h-10 px-3 text-xs font-bold preps-btn-secondary whitespace-nowrap disabled:opacity-50"
                >
                  {savingSiteDefaults ? 'Saving...' : 'Save Selected Default'}
                </button>
              </div>
            </div>
          </ReusableCard>
        </section>
      )}

      {/* SECTION B & C: ADMIN-ONLY VISUAL THEMES & NAVIGATION LAYOUTS */}
      {isAdmin && (
        <>
          <section id="settings-themes" className="scroll-mt-24">
            <ReusableCard className="space-y-5">
              <div
                className="space-y-1 pb-4"
                style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}
              >
                <p className="text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-accent flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin Appearance Studio · 16 Distinct Color Palettes</span>
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold preps-text-primary">
                  Preview &amp; Choose Theme Palette
                </h2>
                <p className="text-sm preps-text-secondary">
                  Active preview:{' '}
                  <strong className="font-semibold preps-text-primary">
                    {activeThemeConfig.name}
                  </strong>{' '}
                  · Published default for everyone: {siteDefaultThemeName} ({siteDefaultLayoutName}). Click &quot;Set Active Style as Site Default&quot; above to publish to all students.
                </p>
              </div>

              <ThemeSelectorGrid />
            </ReusableCard>
          </section>

          <section id="settings-layouts" className="scroll-mt-24">
            <ReusableCard>
              <LayoutStyleSelector />
            </ReusableCard>
          </section>
        </>
      )}

      {/* SECTION D & E: DISPLAY COMFORT + FOCUS & AUDIO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section id="settings-display" className="lg:col-span-6 scroll-mt-24">
          <ReusableCard className="space-y-5 h-full">
            <div>
              <h2 className="font-display text-lg font-bold preps-text-primary">
                {isAdmin ? 'Display Mode, Text Scale & Eye Comfort' : 'Reading Text Scale & Eye Comfort'}
              </h2>
              <p className="text-xs preps-text-secondary mt-0.5">
                {isAdmin
                  ? 'Quickly preview Light/Dark/Sepia, adjust text size, or enable eye-care and lite mode.'
                  : 'Adjust reading text size or enable eye-care and lite performance mode for comfortable study.'}
              </p>
            </div>

            {isAdmin ? (
              /* Quick Mode Buttons (Admin only) */
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Quick theme mode">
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
                      className={`flex flex-col items-start gap-1 p-2.5 sm:p-3 text-left transition-all min-w-0 ${
                        active ? 'preps-btn-primary' : 'preps-btn-secondary'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-xs font-bold truncate w-full">{mode.label}</span>
                      <span className="text-[11px] leading-tight opacity-80 truncate w-full">
                        {mode.detail}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                data-testid="admin-managed-appearance-notice"
                className="px-3.5 py-2.5 rounded-xl preps-surface-subcard flex items-start gap-2.5 text-xs"
              >
                <ShieldCheck className="w-4 h-4 preps-text-accent shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold preps-text-primary">
                    Site Theme &amp; Navigation Managed by Prepskm Admin
                  </p>
                  <p className="preps-text-secondary mt-0.5">
                    Active site default:{' '}
                    <strong className="preps-text-primary">{siteDefaultThemeName}</strong> ·{' '}
                    <strong className="preps-text-primary">{siteDefaultLayoutName}</strong>
                  </p>
                </div>
              </div>
            )}

            {/* Reading Font Scale */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                  <Type className="w-4 h-4 preps-text-accent shrink-0" />
                  <span>Reading Text Size</span>
                </p>
                <span className="font-mono text-xs font-bold preps-text-secondary">
                  {FONT_SCALE_VALUES[fontScale]}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Reading text scale">
                {fontScaleOptions.map((opt) => {
                  const selected = fontScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`font-scale-${opt.id}`}
                      aria-pressed={selected}
                      onClick={() => {
                        playClick();
                        setFontScale(opt.id);
                      }}
                      className={`px-2.5 py-2 text-xs font-bold transition-all text-center ${
                        selected ? 'preps-btn-primary' : 'preps-btn-secondary'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="block font-mono text-[10px] opacity-80">{opt.sample}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eye-Care & Lite Mode Toggles */}
            <div className="divide-y pt-1" style={{ borderColor: 'var(--border-color)' }}>
              <div className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                    <BookOpenText className="w-4 h-4 preps-text-accent shrink-0" />
                    <span>Warm Paper Eye-Care Filter</span>
                  </p>
                  <p className="text-xs preps-text-secondary mt-0.5">
                    Softens glare across notes &amp; mocks during long study sessions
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

              <div
                className="pt-3 flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                    <Zap className="w-4 h-4 preps-text-accent shrink-0" />
                    <span>Lite Performance Mode</span>
                  </p>
                  <p className="text-xs preps-text-secondary mt-0.5">
                    Disables heavy decorative textures for maximum speed on mobile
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
            </div>
          </ReusableCard>
        </section>

        {/* SECTION E: FOCUS, AUDIO & SIDEBAR CONTROLS */}
        <section id="settings-focus" className="lg:col-span-6 scroll-mt-24">
          <ReusableCard className="space-y-4 h-full">
            <div>
              <h2 className="font-display text-lg font-bold preps-text-primary">
                Focus Mode, Audio &amp; Navigation Controls
              </h2>
              <p className="text-xs preps-text-secondary mt-0.5">
                Launch distraction-free Zen Study, toggle audio cues, or adjust desktop sidebar behavior.
              </p>
            </div>

            <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
              {/* Zen Focus Mode */}
              <div className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                    <Maximize2 className="w-4 h-4 preps-text-accent shrink-0" />
                    <span>Zen Focus Study Mode</span>
                  </p>
                  <p className="text-xs preps-text-secondary mt-0.5">
                    Fullscreen distraction-free Pomodoro study timer with ambient focus screen
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="settings-launch-zen"
                  onClick={() => {
                    playClick();
                    setZenMode(true);
                  }}
                  className="px-3.5 py-2 text-xs font-bold preps-btn-primary whitespace-nowrap shrink-0"
                >
                  Launch Zen
                </button>
              </div>

              {/* UI & Exam Sound Effects */}
              <div
                className="py-3 flex items-center justify-between gap-3"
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

              {/* Compact Sidebar Rail Preference */}
              <div
                className="pt-3 flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold preps-text-primary flex items-center gap-1.5">
                    <PanelLeftClose className="w-4 h-4 preps-text-accent shrink-0" />
                    <span>Compact Icon Sidebar</span>
                  </p>
                  <p className="text-xs preps-text-secondary mt-0.5">
                    Collapse desktop side rail into compact icons for wider reading space
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="toggle-compact-sidebar"
                  aria-pressed={sidebarCollapsed}
                  onClick={() => {
                    playToggle(!sidebarCollapsed);
                    toggleSidebarCollapsed();
                  }}
                  className={`px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    sidebarCollapsed ? 'preps-btn-primary' : 'preps-btn-secondary'
                  }`}
                >
                  {sidebarCollapsed ? 'Compact' : 'Expanded'}
                </button>
              </div>
            </div>
          </ReusableCard>
        </section>
      </div>

      {/* SECTION F: INTERFACE LANGUAGE (ALL 8 LANGUAGES) */}
      <section id="settings-language" className="scroll-mt-24">
        <ReusableCard className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold preps-text-primary flex items-center gap-2">
                <Globe className="w-4 h-4 preps-text-accent shrink-0" />
                <span>Interface Language (All 8 Languages)</span>
              </h2>
              <p className="text-xs preps-text-secondary mt-0.5">
                Current:{' '}
                <strong className="font-semibold preps-text-primary">
                  {currentLanguageMeta.nativeLabel} ({currentLanguageMeta.label})
                </strong>
              </p>
            </div>
            <span className="font-mono text-xs font-bold uppercase preps-text-secondary shrink-0">
              {lang}
            </span>
          </div>

          <div
            data-testid="language-selector-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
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
      </section>

      {/* SECTION G: RESET ALL PREFERENCES */}
      <section id="settings-reset" className="scroll-mt-24">
        <ReusableCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold preps-text-primary">
              Reset All Display &amp; App Preferences
            </h2>
            <p className="text-xs preps-text-secondary mt-0.5">
              {isAdmin
                ? `Restores ${siteDefaultThemeName} theme, ${siteDefaultLayoutName} layout, Standard text scale, and English interface without touching your study progress.`
                : 'Restores Standard text scale, audio preferences, and English interface without touching your study progress.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="settings-reset-all"
            onClick={handleResetAllPreferences}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold preps-btn-secondary whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Defaults</span>
          </button>
        </ReusableCard>
      </section>
    </div>
  );
}

