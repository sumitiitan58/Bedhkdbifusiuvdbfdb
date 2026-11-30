import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BookOpenText,
  Command,
  Globe,
  Maximize2,
  Menu,
  Search,
  UserCircle2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { NotificationBellDrawer } from './NotificationBellDrawer';
import { PUBLIC_NAV_ROUTES, isRouteActive } from '../utils/navigation';
import { useAuth } from '../context/AuthContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { SUPPORTED_LANGUAGES, useLanguage } from '../context/LanguageContext';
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
  const { lang, setLang, paperEyeCare, togglePaperEyeCare, t } = useLanguage();
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [langMenuOpen]);

  const avatarSrc = profile?.photoURL || firebaseUser?.photoURL || '';
  const rawDisplayName = profile?.displayName?.trim() || firebaseUser?.displayName?.trim() || '';
  const hasCustomName =
    Boolean(rawDisplayName) && rawDisplayName.toLowerCase() !== 'prepskm student';
  const displayFirstName = rawDisplayName ? rawDisplayName.split(' ')[0] : 'Profile';

  return (
    <header
      data-testid="top-navbar"
      className="sticky top-0 z-30 h-16 bg-[#060A14]/88 backdrop-blur-xl border-b border-slate-400/[0.14]"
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
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-400/20 text-[#F8FAFC] hover:bg-white/[0.06] transition-colors shrink-0"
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
          className="hidden xl:flex items-center gap-1 p-1 rounded-full bg-[#0B1120]/90 border border-slate-400/[0.14] shrink-0"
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
                className={`relative px-4 py-1.5 rounded-full text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-white'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="topNavActivePill"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-[#2563EB] to-[#00D4FF]/80 shadow-[0_0_20px_rgba(0,212,255,0.35)]"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Search + 8-Language Switcher + Eye-Care + Notifications + Zen + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playClick();
              setCommandPaletteOpen(true);
            }}
            aria-label="Open global search command palette"
            title="Search chapters, PYQs, mocks (⌘K)"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-400/[0.14] bg-[#0B1120]/85 text-xs font-semibold text-[#94A3B8] hover:border-[#00D4FF]/50 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-[#00D4FF] shrink-0" />
            <kbd className="hidden md:inline-flex items-center gap-0.5 font-mono text-[10px] font-bold text-[#94A3B8]">
              <Command className="w-2.5 h-2.5" />K
            </kbd>
          </button>

          {/* Global 8-Language Switcher */}
          <div ref={langMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                playClick();
                setLangMenuOpen((v) => !v);
              }}
              aria-label="Switch interface language"
              title="Global Languages (8)"
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border border-slate-400/[0.14] bg-[#0B1120]/85 text-xs font-mono font-bold uppercase text-slate-300 hover:border-[#00D4FF]/50 hover:text-white transition-colors shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-[#00D4FF]" />
              <span className="hidden sm:inline">{lang}</span>
            </button>
            {langMenuOpen && (
              <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-[#0B1120] border border-slate-700/80 shadow-2xl p-1.5 z-50">
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      playClick();
                      setLang(opt.code);
                      setLangMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors ${
                      lang === opt.code
                        ? 'bg-[#00D4FF]/15 text-[#00D4FF] font-bold'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <span>{opt.nativeLabel}</span>
                    <span className="font-mono text-[10px] uppercase opacity-75">{opt.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Paper / E-Ink Eye-Care Toggle */}
          <button
            type="button"
            onClick={() => {
              playClick();
              togglePaperEyeCare();
            }}
            aria-pressed={paperEyeCare}
            aria-label="Toggle Paper E-Ink Eye-Care reading mode"
            title={paperEyeCare ? 'Eye-Care Paper Mode On' : 'Switch to Warm Paper Eye-Care Mode'}
            className={`hidden md:inline-flex items-center justify-center h-9 w-9 rounded-xl border transition-colors shrink-0 ${
              paperEyeCare
                ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                : 'border-slate-400/[0.14] bg-[#0B1120]/85 text-slate-400 hover:border-amber-400/40 hover:text-amber-300'
            }`}
          >
            <BookOpenText className="w-4 h-4" />
          </button>

          {/* Study Alerts & Streak Notification Bell */}
          <NotificationBellDrawer />

          <button
            type="button"
            onClick={() => {
              playClick();
              setZenMode(true);
            }}
            aria-label="Toggle Zen Focus Mode"
            title="Zen Focus Mode"
            className="hidden lg:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-[#00D4FF]/25 bg-[#00D4FF]/10 text-[#00D4FF] text-xs font-bold hover:bg-[#00D4FF]/20 transition-colors whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{t('top.zen', 'Zen')}</span>
          </button>

          {firebaseUser ? (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/workspace"
                onClick={() => playNav()}
                data-testid="navbar-continue-studying"
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-xs font-bold text-white transition-all whitespace-nowrap shrink-0 shadow-[0_8px_22px_-6px_rgba(255,122,0,0.55)]"
              >
                <span>Continue Studying →</span>
              </Link>
              <Link
                to="/profile"
                onClick={() => playNav()}
                data-testid="navbar-user-pill"
                aria-label="Student Profile and Season XP"
                className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-slate-400/20 bg-[#0B1120]/90 hover:border-[#22D3EE]/50 text-[#F8FAFC] text-xs font-bold transition-all whitespace-nowrap shrink-0"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={profile?.displayName ?? 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <UserCircle2 className="w-4 h-4 text-[#22D3EE] shrink-0" />
                )}
                <span className="max-w-[84px] truncate">{displayFirstName}</span>
                <span className="font-mono text-[11px] font-bold tabular-nums text-[#22D3EE]">
                  {progression.seasonXp.toLocaleString('en-IN')} XP
                </span>
              </Link>
            </div>
          ) : hasCustomName ? (
            <Link
              to="/profile"
              onClick={() => playNav()}
              data-testid="navbar-user-pill"
              aria-label="Student Profile and Season XP"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-white text-xs font-bold transition-all whitespace-nowrap shrink-0 shadow-[0_8px_22px_-6px_rgba(255,122,0,0.55)]"
            >
              <UserCircle2 className="w-4 h-4 text-white shrink-0" />
              <span className="max-w-[96px] truncate">{displayFirstName}</span>
              <span className="font-mono text-[11px] font-bold tabular-nums text-white/90">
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
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-xs sm:text-sm font-bold text-white transition-all whitespace-nowrap shrink-0 shadow-[0_8px_24px_-6px_rgba(255,122,0,0.6)]"
            >
              <span>{isGuest ? 'Start Free →' : t('top.signIn', 'Start Free →')}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
