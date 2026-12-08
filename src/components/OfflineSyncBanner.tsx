import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CloudOff, RefreshCw, X } from 'lucide-react';
import {
  flushOfflineQueue,
  loadOfflineQueue,
  saveOfflineMaterialSnapshot,
} from '../utils/offlineSyncManager';
import { usePlatformData } from '../context/PlatformDataContext';

/**
 * Monitors real browser connectivity (using both navigator.onLine and a lightweight
 * same-origin probe to eliminate false-positive Offline banners), caches downloaded
 * study materials locally, and provides an active Retry sync action.
 */
export function OfflineSyncBanner() {
  const { materials } = usePlatformData();
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [checking, setChecking] = useState(false);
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

  const verifyConnectivity = useCallback(async (showReconnectedToast = false) => {
    if (typeof window === 'undefined') return true;
    setChecking(true);
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`/site.webmanifest?ping=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      const reachable = res.ok || res.status < 500;
      setIsOnline(reachable);
      if (reachable) {
        const { syncedCount } = flushOfflineQueue();
        setPendingCount(0);
        if (syncedCount > 0 || showReconnectedToast) {
          setDismissed(false);
          setSyncNotice(
            syncedCount > 0
              ? `Back online! Synced ${syncedCount} offline study update(s).`
              : 'Connection verified — live sync active.'
          );
          window.setTimeout(() => setSyncNotice(null), 3500);
        }
      }
      return reachable;
    } catch {
      const fallbackOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setIsOnline(fallbackOnline);
      if (!fallbackOnline) {
        setPendingCount(loadOfflineQueue().length);
      }
      return fallbackOnline;
    } finally {
      setChecking(false);
    }
  }, []);

  // Verify on mount only if navigator.onLine reports false (avoids false positives on load)
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      void verifyConnectivity(false);
    }
  }, [verifyConnectivity]);

  useEffect(() => {
    const handleOffline = () => {
      // Confirm via real probe before displaying Offline Mode banner
      void verifyConnectivity(false).then((reachable) => {
        if (!reachable) {
          setIsOnline(false);
          setDismissed(false);
          setPendingCount(loadOfflineQueue().length);
        }
      });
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
  }, [verifyConnectivity]);

  if ((isOnline && !syncNotice) || dismissed) return null;

  return (
    <div
      data-testid="offline-sync-banner"
      role="status"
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
            Offline Mode active — saved notes ready
            {pendingCount > 0 ? ` (${pendingCount} queued)` : ''}.
          </span>
          <button
            type="button"
            disabled={checking}
            aria-label="Retry connection"
            onClick={() => void verifyConnectivity(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#fdba74] text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking' : 'Retry'}</span>
          </button>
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
