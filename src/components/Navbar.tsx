import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Command,
  Maximize2,
  Menu,
  Palette,
  Search,
  Settings,
  UserCircle2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { NotificationBellDrawer } from './NotificationBellDrawer';
import { TopToolsRibbon } from './layout/TopToolsRibbon';
import { PUBLIC_NAV_ROUTES, isRouteActive } from '../utils/navigation';
import { useAuth } from '../context/AuthContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { playClick, playNav } from '../utils/soundEffects';

interface NavbarProps {
  onOpenSidebar?: () => void;
  hideSidebarToggle?: boolean;
}

const NAV_LANG_KEYS: Record<string, string> = {
  '/': 'nav.home',
  '/materials': 'nav.materials',
  '/dpp': 'nav.dpp',
  '/cbt-mocks': 'nav.mocks',
  '/arena': 'nav.arena',
};

export function Navbar({ onOpenSidebar, hideSidebarToggle = false }: NavbarProps) {
  const location = useLocation();
  const { firebaseUser, profile, isGuest, openOnboardingModal } = useAuth();
  const { progression, setCommandPaletteOpen, setZenMode } = usePrepskm2();
  const { t } = useLanguage();
  const { activeThemeConfig, activeLayoutConfig, openThemeStudio } = useTheme();

  const avatarSrc = profile?.photoURL || firebaseUser?.photoURL || '';
  const rawDisplayName = profile?.displayName?.trim() || firebaseUser?.displayName?.trim() || '';
  const hasCustomName =
    Boolean(rawDisplayName) && rawDisplayName.toLowerCase() !== 'prepskm student';
  const displayFirstName = rawDisplayName ? rawDisplayName.split(' ')[0] : 'Profile';

  const isFloatingPill = activeLayoutConfig.headerVariant === 'floating-pill';
  const isCompact = activeLayoutConfig.headerVariant === 'compact';

  return (
    <div className="sticky top-0 z-30">
      <header
        data-testid="top-navbar"
        className={`ui-shell-navbar transition-all duration-200 ${
          isFloatingPill
            ? 'mx-3 sm:mx-5 mt-2.5 h-14 rounded-2xl shadow-xl border'
            : isCompact
              ? 'h-13'
              : 'h-16'
        }`}
        style={
          isFloatingPill
            ? {
                borderColor: 'var(--border-strong)',
                borderRadius: 'calc(var(--radius-card) + 2px)',
              }
            : undefined
        }
      >
        <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-5 md:px-6 h-full flex items-center justify-between gap-3">
        {/* Left: Mobile Drawer Trigger + Brand Logo */}
        <div className="flex items-center gap-2 shrink-0">
          {!hideSidebarToggle && onOpenSidebar && (
            <button
              type="button"
              onClick={() => {
                playClick();
                onOpenSidebar();
              }}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 preps-btn-secondary shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          <Link
            to="/"
            onClick={() => playNav()}
            aria-label="Prepskm Home"
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:rounded-xl"
          >
            <BrandLogo variant="navbar" />
          </Link>
        </div>

        {/* Center: Clean Streamlined Navigation Links (Desktop) */}
        <nav
          aria-label="Primary student navigation"
          className="hidden xl:flex items-center gap-1 p-1 shrink-0 preps-surface-subcard"
          style={{ borderRadius: 'var(--radius-badge)' }}
        >
          {PUBLIC_NAV_ROUTES.map((item) => {
            const active = isRouteActive(location.pathname, item.path);
            const label = t(NAV_LANG_KEYS[item.path] ?? '', item.label);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => playNav()}
                aria-current={active ? 'page' : undefined}
                className="relative px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                style={{
                  borderRadius: 'var(--radius-badge)',
                  color: active ? 'var(--text-on-accent)' : 'var(--text-secondary)',
                }}
              >
                {active && (
                  <motion.span
                    layoutId="topNavActivePill"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="absolute inset-0 shadow-sm"
                    style={{
                      borderRadius: 'var(--radius-badge)',
                      backgroundColor: 'var(--accent-primary)',
                    }}
                  />
                )}
                <span className="relative z-10">{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Search + Notifications + Settings + Zen + Theme Switcher + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playClick();
              setCommandPaletteOpen(true);
            }}
            aria-label="Open global search command palette"
            title="Search chapters, PYQs, mocks (⌘K)"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs font-semibold preps-btn-secondary whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 preps-text-accent shrink-0" />
            <kbd className="hidden md:inline-flex items-center gap-0.5 font-mono text-[10px] font-bold preps-text-secondary">
              <Command className="w-2.5 h-2.5" />K
            </kbd>
          </button>

          {/* Study Alerts & Streak Notification Bell */}
          <NotificationBellDrawer />

          {/* Profile Settings Shortcut (UI Styles, Theme & Language) */}
          <Link
            to="/profile?tab=settings"
            onClick={() => playNav()}
            data-testid="navbar-settings-link"
            aria-label="Open UI Styles, Theme and Language Settings"
            title="UI Styles, Theme & Language Settings"
            className="inline-flex items-center justify-center h-9 w-9 preps-btn-secondary shrink-0"
          >
            <Settings className="w-4 h-4" />
          </Link>

          <button
            type="button"
            onClick={() => {
              playClick();
              setZenMode(true);
            }}
            aria-label="Toggle Zen Focus Mode"
            title="Zen Focus Mode"
            className="hidden lg:inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-bold preps-btn-secondary preps-text-accent whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{t('top.zen', 'Zen')}</span>
          </button>

          {/* Sleek Theme Switcher Trigger Button (right next to Zen) */}
          <button
            type="button"
            onClick={() => {
              playClick();
              openThemeStudio();
            }}
            data-testid="navbar-theme-trigger"
            aria-label={`Open Theme Studio — current style: ${activeThemeConfig.name}`}
            title={`Style: ${activeThemeConfig.name} (click to switch)`}
            className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs font-bold preps-btn-secondary whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20 dark:border-white/30"
              style={{ backgroundColor: activeThemeConfig.swatches[1] }}
            />
            <Palette className="w-3.5 h-3.5 sm:hidden preps-text-accent shrink-0" />
            <span className="hidden sm:inline max-w-[104px] truncate">
              {activeThemeConfig.shortName}
            </span>
          </button>

          {firebaseUser ? (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/workspace"
                onClick={() => playNav()}
                data-testid="navbar-continue-studying"
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold preps-btn-primary preps-cli-prompt whitespace-nowrap shrink-0"
              >
                <span>Continue Studying →</span>
              </Link>
              <Link
                to="/profile"
                onClick={() => playNav()}
                data-testid="navbar-user-pill"
                aria-label="Student Profile and Settings"
                className="inline-flex items-center gap-2 h-9 px-3 text-xs font-bold preps-btn-secondary whitespace-nowrap shrink-0"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={profile?.displayName ?? 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <UserCircle2 className="w-4 h-4 preps-text-accent shrink-0" />
                )}
                <span className="max-w-[84px] truncate">{displayFirstName}</span>
                <span className="font-mono text-[11px] font-bold tabular-nums preps-text-accent">
                  {progression.seasonXp.toLocaleString('en-IN')} XP
                </span>
              </Link>
            </div>
          ) : hasCustomName ? (
            <Link
              to="/profile"
              onClick={() => playNav()}
              data-testid="navbar-user-pill"
              aria-label="Student Profile and Settings"
              className="inline-flex items-center gap-2 h-9 px-4 text-xs font-bold preps-btn-primary preps-cli-prompt whitespace-nowrap shrink-0"
            >
              <UserCircle2 className="w-4 h-4 shrink-0" />
              <span className="max-w-[96px] truncate">{displayFirstName}</span>
              <span className="font-mono text-[11px] font-bold tabular-nums opacity-90">
                {progression.seasonXp.toLocaleString('en-IN')} XP
              </span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                playClick();
                openOnboardingModal();
              }}
              data-testid="navbar-user-pill"
              aria-label="Start Free on Prepskm"
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs sm:text-sm font-bold preps-btn-primary preps-cli-prompt whitespace-nowrap shrink-0"
            >
              <span>{isGuest ? 'Start Free →' : t('top.signIn', 'Start Free →')}</span>
            </button>
          )}
        </div>
        </div>
      </header>
      {activeLayoutConfig.showTopRibbon && !hideSidebarToggle && <TopToolsRibbon />}
    </div>
  );
}
