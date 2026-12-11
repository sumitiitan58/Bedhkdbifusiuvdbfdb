import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FolderOpen,
  Gamepad2,
  GitPullRequest,
  Home,
  Layers,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PUBLIC_NAV_ROUTES, isRouteActive } from '../utils/navigation';
import { useAuth } from '../context/AuthContext';
import { usePlatformData } from '../context/PlatformDataContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { useLanguage } from '../context/LanguageContext';
import { useExam } from '../context/ExamContext';
import { extractMistakeEntries } from '../utils/testAnalysisEngine';
import { playClick, playNav } from '../utils/soundEffects';
import type { RoutePath } from '../types';

interface DeepToolLink {
  id: string;
  to: string;
  matchPath: RoutePath;
  matchTab?: string;
  labelKey: string;
  fallbackLabel: string;
  icon: typeof FileSpreadsheet;
  accent?: string;
}

const DEEP_TOOL_LINKS: DeepToolLink[] = [
  {
    id: 'workspace',
    to: '/workspace',
    matchPath: '/workspace',
    labelKey: 'sidebar.workspace',
    fallbackLabel: 'Study Workspace',
    icon: Layers,
    accent: 'text-[#38BDF8]',
  },
  {
    id: 'materials',
    to: '/materials',
    matchPath: '/materials',
    labelKey: 'sidebar.materials',
    fallbackLabel: 'Study Materials & Notes',
    icon: BookOpen,
  },
  {
    id: 'more',
    to: '/more',
    matchPath: '/more',
    labelKey: 'sidebar.more',
    fallbackLabel: 'More (Guess Papers)',
    icon: FolderOpen,
  },
  {
    id: 'dpp',
    to: '/dpp',
    matchPath: '/dpp',
    labelKey: 'sidebar.dpp',
    fallbackLabel: 'Chapter DPPs',
    icon: FileSpreadsheet,
  },
  {
    id: 'cbt-mocks',
    to: '/cbt-mocks',
    matchPath: '/cbt-mocks',
    labelKey: 'sidebar.mocks',
    fallbackLabel: 'CBT Mock Tests',
    icon: ClipboardCheck,
    accent: 'text-[#06B6D4]',
  },
  {
    id: 'ncert',
    to: '/learn?tab=ncert',
    matchPath: '/learn',
    matchTab: 'ncert',
    labelKey: 'sidebar.ncert',
    fallbackLabel: 'NCERT-to-PYQ',
    icon: BookOpenCheck,
    accent: 'text-[#F97316]',
  },
  {
    id: 'preps-ai',
    to: '/preps-ai',
    matchPath: '/preps-ai',
    labelKey: 'sidebar.ai',
    fallbackLabel: 'Preps AI Chat',
    icon: Sparkles,
  },
  {
    id: 'analysis',
    to: '/analytics',
    matchPath: '/analytics',
    labelKey: 'sidebar.analysis',
    fallbackLabel: 'Test Analysis',
    icon: BarChart3,
  },
  {
    id: 'mistakes',
    to: '/mistakes',
    matchPath: '/mistakes',
    labelKey: 'sidebar.mistakes',
    fallbackLabel: 'Mistake Notebook',
    icon: BookMarked,
  },
  {
    id: 'tukka-lab',
    to: '/tukka-lab',
    matchPath: '/tukka-lab',
    labelKey: 'sidebar.tukka',
    fallbackLabel: 'Tukka Lab & Strategy',
    icon: Target,
    accent: 'text-[#C6FF00]',
  },
  {
    id: 'social',
    to: '/social',
    matchPath: '/social',
    labelKey: 'sidebar.social',
    fallbackLabel: 'Study Squads & Duels',
    icon: Users,
    accent: 'text-[#38BDF8]',
  },
  {
    id: 'contribute',
    to: '/contribute',
    matchPath: '/contribute',
    labelKey: 'sidebar.contribute',
    fallbackLabel: 'Topper UGC Notes',
    icon: GitPullRequest,
    accent: 'text-emerald-400',
  },
  {
    id: 'arena',
    to: '/arena',
    matchPath: '/arena',
    labelKey: 'sidebar.arena',
    fallbackLabel: 'Apex Arena',
    icon: Gamepad2,
    accent: 'text-[#F97316]',
  },
  {
    id: 'profile',
    to: '/profile',
    matchPath: '/profile',
    labelKey: 'sidebar.profile',
    fallbackLabel: 'Profile & Streaks',
    icon: UserCircle2,
  },
  {
    id: 'settings',
    to: '/profile?tab=settings',
    matchPath: '/profile',
    matchTab: 'settings',
    labelKey: 'sidebar.settings',
    fallbackLabel: 'Settings (A–Z)',
    icon: Settings,
  },
];

const PRIMARY_ICONS: Record<string, typeof Home> = {
  '/': Home,
  '/materials': BookOpen,
  '/dpp': FileSpreadsheet,
  '/cbt-mocks': ClipboardCheck,
  '/arena': Gamepad2,
  '/more': FolderOpen,
};

interface AppSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  position?: 'left' | 'right';
  forceExpanded?: boolean;
  desktopHidden?: boolean;
}

export function AppSidebar({
  mobileOpen,
  onCloseMobile,
  position = 'left',
  forceExpanded = false,
  desktopHidden = false,
}: AppSidebarProps) {
  const location = useLocation();
  const { isAdmin, openOnboardingModal, cohortId, selectCohort } = useAuth();
  const { allCohorts, attempts, questions, resolvedMistakeIds } = usePlatformData();
  const { sidebarCollapsed, toggleSidebarCollapsed } = usePrepskm2();
  const { t } = useLanguage();
  const { trackConfig } = useExam();

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const currentTab = searchParams.get('tab');
  const urlTrackParam = searchParams.get('track');
  const urlViewingCohort = useMemo(() => {
    if (!urlTrackParam || urlTrackParam === 'all' || urlTrackParam === cohortId) return null;
    return allCohorts.find((c) => c.id === urlTrackParam) ?? null;
  }, [allCohorts, cohortId, urlTrackParam]);

  const unresolvedMistakeCount = useMemo(() => {
    if (attempts.length === 0) return 0;
    const resolvedSet = new Set(resolvedMistakeIds);
    return extractMistakeEntries(attempts, questions).filter(
      (m) => !resolvedSet.has(m.questionId)
    ).length;
  }, [attempts, questions, resolvedMistakeIds]);

  const isDesktopCollapsed = forceExpanded ? false : sidebarCollapsed;
  const isRightRail = position === 'right';

  const renderSidebarInner = (isMobileDrawer: boolean) => {
    const collapsed = !isMobileDrawer && isDesktopCollapsed;

    return (
      <div
        className="flex flex-col h-full ui-shell-sidebar transition-colors duration-200"
        style={
          !isMobileDrawer && isRightRail
            ? {
                borderRightWidth: 0,
                borderLeftWidth: 'var(--border-width)',
                borderLeftStyle: 'solid',
                borderLeftColor: 'var(--border-color)',
              }
            : undefined
        }
      >
        {/* Header / Chevron Rail Toggle */}
        <div
          className={`h-16 flex items-center shrink-0 ${
            collapsed ? 'px-2 justify-center' : 'px-4 justify-between'
          }`}
          style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}
        >
          {isMobileDrawer ? (
            <>
              <Link
                to="/"
                onClick={() => {
                  playNav();
                  onCloseMobile();
                }}
                className="inline-flex items-center gap-1.5"
              >
                <BrandLogo variant="navbar" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onCloseMobile();
                }}
                aria-label="Close navigation drawer"
                className="p-2 preps-btn-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </>
          ) : (
            <>
              {!collapsed && (
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] preps-text-secondary">
                  {t('sidebar.deepTools', 'Deep Tools')}
                </span>
              )}
              {!forceExpanded && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    toggleSidebarCollapsed();
                  }}
                  aria-label={collapsed ? 'Expand deep tools sidebar' : 'Collapse deep tools sidebar'}
                  title={collapsed ? 'Expand Deep Tools (236px)' : 'Collapse to Icon Rail (68px)'}
                  className="inline-flex items-center justify-center h-9 w-9 preps-btn-secondary shrink-0"
                >
                  {collapsed ? (
                    isRightRail ? (
                      <ChevronLeft className="w-4 h-4 preps-text-accent" />
                    ) : (
                      <ChevronRight className="w-4 h-4 preps-text-accent" />
                    )
                  ) : isRightRail ? (
                    <ChevronRight className="w-4 h-4 preps-text-accent" />
                  ) : (
                    <ChevronLeft className="w-4 h-4 preps-text-accent" />
                  )}
                </button>
              )}
            </>
          )}
        </div>

        {/* Navigation Sections */}
        <div className={`flex-1 overflow-y-auto py-4 space-y-5 ${collapsed ? 'px-2' : 'px-3'}`}>
          {/* Mobile Drawer shows the 5 Primary Spaces */}
          {isMobileDrawer && (
            <nav aria-label="Primary spaces" className="space-y-1">
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.05em] preps-text-secondary">
                Primary Spaces
              </p>
              {PUBLIC_NAV_ROUTES.map((item) => {
                const active = isRouteActive(location.pathname, item.path);
                const Icon = PRIMARY_ICONS[item.path] ?? Home;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => {
                      playNav();
                      onCloseMobile();
                    }}
                    className={`flex items-center gap-3 px-3 py-2.5 text-sm font-semibold transition-colors ${
                      active ? 'preps-btn-primary' : 'preps-text-primary hover:opacity-80'
                    }`}
                    style={{ borderRadius: 'var(--radius-btn)' }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          {/* Deep Tools Rail */}
          <nav aria-label="Deep study tools" className="space-y-1">
            {isMobileDrawer && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.05em] preps-text-secondary">
                {t('sidebar.deepTools', 'Deep Tools')}
              </p>
            )}
            {DEEP_TOOL_LINKS.map((item) => {
              const Icon = item.icon;
              const isTabMatch = item.matchTab
                ? location.pathname === item.matchPath && currentTab === item.matchTab
                : isRouteActive(location.pathname, item.matchPath) &&
                  !(item.matchPath === '/learn' && (currentTab === 'ncert' || currentTab === 'predictor')) &&
                  !(item.matchPath === '/profile' && currentTab === 'settings');
              const label = t(item.labelKey, item.fallbackLabel);
              const showMistakeCount = item.id === 'mistakes' && unresolvedMistakeCount > 0;

              return (
                <Link
                  key={item.id}
                  to={item.to}
                  title={collapsed ? label : undefined}
                  onClick={() => {
                    playNav();
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  aria-current={isTabMatch ? 'page' : undefined}
                  className={`group relative flex items-center ${
                    collapsed ? 'justify-center h-11 w-11 mx-auto' : 'justify-between gap-2.5 px-3 py-2.5'
                  } text-[13px] font-bold transition-all duration-150 ${
                    isTabMatch
                      ? 'preps-btn-secondary'
                      : 'preps-text-secondary hover:preps-text-primary border border-transparent'
                  }`}
                  style={{
                    borderRadius: 'var(--radius-btn)',
                    borderColor: isTabMatch ? 'var(--accent-primary)' : undefined,
                    color: isTabMatch ? 'var(--accent-primary)' : undefined,
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className="w-[18px] h-[18px] shrink-0 transition-colors"
                      style={{
                        color: isTabMatch ? 'var(--accent-primary)' : undefined,
                      }}
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </span>

                  {!collapsed && showMistakeCount && (
                    <span className="font-mono text-[11px] font-bold tabular-nums text-[#EF4444]">
                      {unresolvedMistakeCount}
                    </span>
                  )}

                  {/* Collapsed Hover Tooltip */}
                  {collapsed && (
                    <span
                      role="tooltip"
                      className={`pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute ${
                        isRightRail ? 'right-full mr-3' : 'left-full ml-3'
                      } px-2.5 py-1.5 preps-surface-card preps-text-primary text-xs font-semibold whitespace-nowrap z-50`}
                    >
                      {label}
                    </span>
                  )}
                </Link>
              );
            })}

            {isAdmin && (
              <Link
                to="/admin"
                title={collapsed ? 'Admin Console' : undefined}
                onClick={() => {
                  playNav();
                  if (isMobileDrawer) onCloseMobile();
                }}
                className={`group flex items-center ${
                  collapsed ? 'justify-center h-11 w-11 mx-auto' : 'gap-2.5 px-3 py-2.5'
                } text-[13px] font-semibold preps-text-accent-primary hover:opacity-85 transition-opacity`}
                style={{ borderRadius: 'var(--radius-btn)' }}
              >
                <ShieldCheck className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span className="truncate">Admin Console</span>}
              </Link>
            )}
          </nav>
        </div>

        {/* Bottom Track Summary (Expanded Only) */}
        {!collapsed && (
          <div
            className="p-3 shrink-0"
            style={{ borderTop: 'var(--border-width) solid var(--border-color)' }}
          >
            <div className="preps-surface-subcard p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.05em] preps-text-secondary">
                  Active Track
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    if (isMobileDrawer) onCloseMobile();
                    openOnboardingModal();
                  }}
                  className="text-xs font-semibold preps-text-accent hover:underline"
                >
                  Change
                </button>
              </div>
              <p className="font-display text-sm font-bold preps-text-primary truncate">
                {trackConfig.primaryExamName}
              </p>
              {urlViewingCohort && (
                <div
                  data-testid="sidebar-viewing-track"
                  className="pt-2 flex items-center justify-between gap-2 text-[11px]"
                  style={{ borderTop: '1px solid var(--border-color)' }}
                >
                  <span className="preps-text-accent truncate">
                    Viewing:{' '}
                    <strong className="font-semibold preps-text-primary">
                      {urlViewingCohort.shortLabel || urlViewingCohort.label}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      void selectCohort(urlViewingCohort.id);
                    }}
                    className="shrink-0 font-semibold preps-text-accent hover:underline whitespace-nowrap"
                  >
                    Set as Active
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Deep-Tools Sidebar: Left or Right, Collapsible or Always Expanded */}
      {!desktopHidden && (
        <aside
          data-testid={`desktop-sidebar-${position}`}
          className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
            isDesktopCollapsed ? 'w-[68px]' : 'w-[236px]'
          }`}
        >
          <div
            className={`fixed top-0 bottom-0 z-40 transition-[width] duration-200 ${
              isRightRail ? 'right-0' : 'left-0'
            } ${isDesktopCollapsed ? 'w-[68px]' : 'w-[236px]'}`}
          >
            {renderSidebarInner(false)}
          </div>
        </aside>
      )}

      {/* Mobile Drawer (< 1024px) */}
      <AnimatePresence>
        {mobileOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation drawer"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10"
            >
              {renderSidebarInner(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
