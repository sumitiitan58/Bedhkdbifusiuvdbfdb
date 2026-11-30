import { useEffect, useState } from 'react';
import { CheckCircle2, CloudOff, RefreshCw, X } from 'lucide-react';
import {
  flushOfflineQueue,
  loadOfflineQueue,
  saveOfflineMaterialSnapshot,
} from '../utils/offlineSyncManager';
import { usePlatformData } from '../context/PlatformDataContext';

/**
 * Monitors browser connectivity, caches downloaded study materials for offline study,
 * and automatically syncs queued Empire/Bubble Formula progress upon reconnection.
 */
export function OfflineSyncBanner() {
  const { materials } = usePlatformData();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [dismissed, setDismissed] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(() => loadOfflineQueue().length);

  // Cache top study materials snapshot locally so downloaded materials stay accessible offline
  useEffect(() => {
    if (materials.length === 0) return;
    materials.slice(0, 12).forEach((m) => {
      saveOfflineMaterialSnapshot({
        id: m.id,
        title: m.title,
        subject: m.subjectId || 'General',
        summary: m.description || 'Offline PrepsKM study sheet',
      });
    });
  }, [materials]);

  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      setDismissed(false);
      setPendingCount(loadOfflineQueue().length);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setDismissed(false);
      const { syncedCount } = flushOfflineQueue();
      setPendingCount(0);
      if (syncedCount > 0) {
        setSyncNotice(`Reconnected! Synced ${syncedCount} offline study & game update(s).`);
        window.setTimeout(() => setSyncNotice(null), 4500);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if ((isOnline && !syncNotice) || dismissed) return null;

  return (
    <div
      data-testid="offline-sync-banner"
      className="fixed top-20 right-4 z-[60] max-w-xs sm:max-w-sm rounded-2xl px-3.5 py-2.5 shadow-2xl border text-xs font-semibold flex items-center gap-2.5"
      style={{
        backgroundColor: '#091224',
        borderColor: isOnline ? 'rgba(16,185,129,0.55)' : 'rgba(249,115,22,0.55)',
        color: isOnline ? '#6ee7b7' : '#fdba74',
      }}
    >
      {isOnline ? (
        <>
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span className="flex-1">{syncNotice}</span>
        </>
      ) : (
        <>
          <CloudOff className="w-4 h-4 shrink-0 text-[#F97316]" />
          <span className="flex-1">
            Offline Mode active — saved notes &amp; games ready
            {pendingCount > 0 ? ` (${pendingCount} queued)` : ''}.
          </span>
          <RefreshCw className="w-3.5 h-3.5 shrink-0 opacity-75" />
        </>
      )}
      <button
        type="button"
        aria-label="Dismiss connectivity notice"
        onClick={() => setDismissed(true)}
        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
