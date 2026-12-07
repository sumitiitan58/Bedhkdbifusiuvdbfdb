import { Link, useLocation } from 'react-router-dom';
import { BookOpen, ClipboardCheck, FileSpreadsheet, Home, Settings } from 'lucide-react';
import { isRouteActive } from '../utils/navigation';
import { useLanguage } from '../context/LanguageContext';
import { playNav } from '../utils/soundEffects';
import type { RoutePath } from '../types';

interface MobileTabItem {
  to: string;
  matchPath: RoutePath;
  matchTab?: string;
  label: string;
  langKey: string;
  icon: typeof Home;
}

const MOBILE_NAV_ITEMS: MobileTabItem[] = [
  { to: '/', matchPath: '/', label: 'Home', langKey: 'mobile.home', icon: Home },
  { to: '/materials', matchPath: '/materials', label: 'Materials', langKey: 'mobile.materials', icon: BookOpen },
  { to: '/dpp', matchPath: '/dpp', label: 'DPPs', langKey: 'mobile.dpp', icon: FileSpreadsheet },
  { to: '/cbt-mocks', matchPath: '/cbt-mocks', label: 'Mocks', langKey: 'mobile.mocks', icon: ClipboardCheck },
  {
    to: '/profile?tab=settings',
    matchPath: '/profile',
    matchTab: 'settings',
    label: 'Settings',
    langKey: 'mobile.settings',
    icon: Settings,
  },
];

export function MobileBottomNav() {
  const location = useLocation();
  const { t } = useLanguage();
  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get('tab');

  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-testid="mobile-bottom-nav"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-15 transition-colors"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderTop: 'var(--border-width) solid var(--border-color)',
      }}
    >
      <div className="grid grid-cols-5 h-full max-w-lg mx-auto px-1">
        {MOBILE_NAV_ITEMS.map((tab) => {
          const active = tab.matchTab
            ? location.pathname === tab.matchPath && currentTab === tab.matchTab
            : isRouteActive(location.pathname, tab.matchPath);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              data-testid={`mobile-nav-${tab.label.toLowerCase()}`}
              onClick={() => playNav()}
              aria-current={active ? 'page' : undefined}
              className="relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-bold transition-colors"
              style={{
                color: active ? 'var(--text-accent)' : 'var(--text-secondary)',
              }}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-[3px] rounded-full"
                  style={{ backgroundColor: 'var(--text-accent)' }}
                />
              )}
              <Icon className={`w-4 h-4 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
              <span className="truncate max-w-full px-0.5">{t(tab.langKey, tab.label)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

