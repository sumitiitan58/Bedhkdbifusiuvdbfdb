export interface OfflineProgressEvent {
  id: string;
  type: 'empire-save' | 'bubble-rank' | 'material-download' | 'quiz-progress';
  label: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
}

export interface OfflineMaterialSnapshot {
  id: string;
  title: string;
  subject: string;
  summary: string;
  savedAtIso: string;
}

export const OFFLINE_QUEUE_STORAGE_KEY = 'prepskm_offline_sync_queue_v1';
export const OFFLINE_MATERIALS_STORAGE_KEY = 'prepskm_offline_materials_v1';

export function loadOfflineQueue(): OfflineProgressEvent[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineProgressEvent[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineProgress(
  type: OfflineProgressEvent['type'],
  label: string,
  payload: Record<string, unknown>
): OfflineProgressEvent[] {
  const existing = loadOfflineQueue();
  const next: OfflineProgressEvent[] = [
    ...existing.slice(-29),
    {
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      label,
      payload,
      createdAtIso: new Date().toISOString(),
    },
  ];
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('prepskm:offline-queue-updated', { detail: next.length }));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function flushOfflineQueue(): { syncedCount: number; items: OfflineProgressEvent[] } {
  const items = loadOfflineQueue();
  if (items.length === 0) return { syncedCount: 0, items: [] };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('prepskm:offline-queue-updated', { detail: 0 }));
    }
  } catch {
    // ignore
  }
  return { syncedCount: items.length, items };
}

export function loadOfflineMaterials(): OfflineMaterialSnapshot[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(OFFLINE_MATERIALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineMaterialSnapshot[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineMaterialSnapshot(item: Omit<OfflineMaterialSnapshot, 'savedAtIso'>): OfflineMaterialSnapshot[] {
  const existing = loadOfflineMaterials().filter((m) => m.id !== item.id);
  const next: OfflineMaterialSnapshot[] = [
    { ...item, savedAtIso: new Date().toISOString() },
    ...existing.slice(0, 39),
  ];
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(OFFLINE_MATERIALS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore
  }
  return next;
}
