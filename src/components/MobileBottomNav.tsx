import { Link, useLocation } from 'react-router-dom';
import { BookOpen, ClipboardCheck, Home, PlaySquare } from 'lucide-react';
import { MOBILE_BOTTOM_TABS, isRouteActive } from '../utils/navigation';
import { useLanguage } from '../context/LanguageContext';
import { playNav } from '../utils/soundEffects';
import type { RoutePath } from '../types';

const TAB_ICONS: Record<string, typeof Home> = {
  '/': Home,
  '/materials': BookOpen,
  '/lectures': PlaySquare,
  '/cbt-mocks': ClipboardCheck,
};

export function MobileBottomNav() {
  const location = useLocation();
  const { t } = useLanguage();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800"
    >
      <div className="grid grid-cols-4 h-full max-w-lg mx-auto px-1">
        {MOBILE_BOTTOM_TABS.map((tab) => {
          const active = isRouteActive(location.pathname, tab.path as RoutePath);
          const Icon = TAB_ICONS[tab.path] ?? Home;
          return (
            <Link
              key={tab.path}
              to={tab.path}
              onClick={() => playNav()}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-[#1D4ED8] dark:text-[#38BDF8]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-5 h-0.5 rounded-full bg-[#1D4ED8] dark:bg-[#38BDF8]"
                />
              )}
              <Icon className={`w-4 h-4 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
              <span className="truncate max-w-full px-1">{t(tab.langKey, tab.label)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
