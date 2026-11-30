import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { playClick } from '../utils/soundEffects';

export function PWAInstallButton() {
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled || !canInstall) return null;

  return (
    <button
      type="button"
      onClick={() => {
        playClick();
        void promptInstall();
      }}
      title="Install Prepskm Study App"
      className="hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300 text-xs font-bold hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0"
    >
      <Download className="w-3.5 h-3.5" />
      <span>Install App</span>
    </button>
  );
}
