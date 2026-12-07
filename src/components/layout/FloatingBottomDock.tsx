import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  Gamepad2,
  Home,
  Layers,
  Settings,
  Sparkles,
  Target,
} from 'lucide-react';
import { isRouteActive } from '../../utils/navigation';
import { playNav } from '../../utils/soundEffects';
import type { RoutePath } from '../../types';

const DOCK_ITEMS: Array<{
  to: RoutePath;
  label: string;
  icon: typeof Home;
}> = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/workspace', label: 'Workspace', icon: Layers },
  { to: '/materials', label: 'Materials', icon: BookOpen },
  { to: '/dpp', label: 'DPPs', icon: FileSpreadsheet },
  { to: '/cbt-mocks', label: 'CBT Mocks', icon: ClipboardCheck },
  { to: '/preps-ai', label: 'Preps AI', icon: Sparkles },
  { to: '/tukka-lab', label: 'Tukka Lab', icon: Target },
  { to: '/arena', label: 'Arena', icon: Gamepad2 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/profile', label: 'Settings', icon: Settings },
];

export function FloatingBottomDock() {
  const location = useLocation();

  return (
    <nav
      aria-label="Floating desktop quick dock"
      data-testid="floating-bottom-dock"
      className="hidden lg:flex fixed bottom-4 left-1/2 -translate-x-1/2 z-40 items-center gap-1 px-2.5 py-2 preps-surface-card shadow-2xl"
      style={{ borderRadius: 'calc(var(--radius-card) + 4px)' }}
    >
      {DOCK_ITEMS.map((item) => {
        const Icon = item.icon;
        const targetTo = item.label === 'Settings' ? '/profile?tab=settings' : item.to;
        const active = isRouteActive(location.pathname, item.to);

        return (
          <Link
            key={item.to}
            to={targetTo}
            onClick={() => playNav()}
            aria-current={active ? 'page' : undefined}
            title={item.label}
            className={`group relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-all duration-150 ${
              active
                ? 'preps-btn-primary -translate-y-0.5'
                : 'preps-text-secondary hover:preps-text-primary hover:-translate-y-0.5'
            }`}
            style={{ borderRadius: 'var(--radius-btn)' }}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className={`whitespace-nowrap ${active ? 'inline' : 'hidden xl:inline'}`}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
