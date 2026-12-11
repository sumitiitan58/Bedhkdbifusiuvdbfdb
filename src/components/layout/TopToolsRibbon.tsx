import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  FileSpreadsheet,
  FolderOpen,
  Gamepad2,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isRouteActive } from '../../utils/navigation';
import { playNav } from '../../utils/soundEffects';
import type { RoutePath } from '../../types';

const RIBBON_LINKS: Array<{
  to: string;
  matchPath: RoutePath;
  label: string;
  icon: typeof Layers;
}> = [
  { to: '/workspace', matchPath: '/workspace', label: 'Workspace', icon: Layers },
  { to: '/materials', matchPath: '/materials', label: 'Materials', icon: BookOpen },
  { to: '/more', matchPath: '/more', label: 'More', icon: FolderOpen },
  { to: '/dpp', matchPath: '/dpp', label: 'Chapter DPPs', icon: FileSpreadsheet },
  { to: '/cbt-mocks', matchPath: '/cbt-mocks', label: 'CBT Mocks', icon: ClipboardCheck },
  { to: '/learn?tab=ncert', matchPath: '/learn', label: 'NCERT-to-PYQ', icon: BookOpenCheck },
  { to: '/preps-ai', matchPath: '/preps-ai', label: 'Preps AI', icon: Sparkles },
  { to: '/tukka-lab', matchPath: '/tukka-lab', label: 'Tukka Lab', icon: Target },
  { to: '/arena', matchPath: '/arena', label: 'Apex Arena', icon: Gamepad2 },
  { to: '/analytics', matchPath: '/analytics', label: 'Analysis', icon: BarChart3 },
  { to: '/mistakes', matchPath: '/mistakes', label: 'Mistakes', icon: BookMarked },
  { to: '/social', matchPath: '/social', label: 'Squads', icon: Users },
];

export function TopToolsRibbon() {
  const location = useLocation();
  const { isAdmin } = useAuth();

  return (
    <div
      data-testid="top-tools-ribbon"
      className="hidden lg:block w-full ui-shell-navbar"
      style={{ borderTop: 'none' }}
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 md:px-6 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {RIBBON_LINKS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(location.pathname, item.matchPath);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => playNav()}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                active ? 'preps-btn-primary' : 'preps-text-secondary hover:preps-text-primary'
              }`}
              style={{ borderRadius: 'var(--radius-btn)' }}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {isAdmin && (
          <Link
            to="/admin"
            onClick={() => playNav()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 preps-text-accent-primary hover:opacity-80"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Admin</span>
          </Link>
        )}
      </div>
    </div>
  );
}
