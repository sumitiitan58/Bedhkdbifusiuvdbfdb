import { computeStudyStreak, toLocalDateKey } from './streakTracker';

export type RealStudyActivityKind =
  | 'diagnostic'
  | 'dpp'
  | 'focus-sprint'
  | 'task'
  | 'mock'
  | 'mistake-retest'
  | 'note-read'
  | 'game';

export interface EarnedActivityState {
  earnedDates: string[];
  totalRealActivities: number;
  lastActivityKind: RealStudyActivityKind | null;
  lastActivityAtIso: string | null;
  diagnosticScore: {
    correct: number;
    total: number;
    accuracyPercent: number;
    avgSecondsPerQ: number;
    initialPrepScore: number;
    completedAtIso: string;
    trackId: string;
  } | null;
  dismissedSavePrompt: boolean;
}

const STORAGE_KEY = 'prepskm_earned_activity_v1';
export const EARNED_ACTIVITY_EVENT = 'prepskm:earned-activity-updated';

const DEFAULT_STATE: EarnedActivityState = {
  earnedDates: [],
  totalRealActivities: 0,
  lastActivityKind: null,
  lastActivityAtIso: null,
  diagnosticScore: null,
  dismissedSavePrompt: false,
};

export function loadEarnedActivityState(): EarnedActivityState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<EarnedActivityState>;
    return {
      earnedDates: Array.isArray(parsed.earnedDates) ? parsed.earnedDates : [],
      totalRealActivities:
        typeof parsed.totalRealActivities === 'number' ? parsed.totalRealActivities : 0,
      lastActivityKind: parsed.lastActivityKind ?? null,
      lastActivityAtIso: parsed.lastActivityAtIso ?? null,
      diagnosticScore: parsed.diagnosticScore ?? null,
      dismissedSavePrompt: Boolean(parsed.dismissedSavePrompt),
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveEarnedActivityState(next: EarnedActivityState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EARNED_ACTIVITY_EVENT, { detail: next }));
  } catch {
    // ignore quota errors
  }
}

/**
 * Records a real completed study activity (Focus Sprint, Task, DPP, Diagnostic, Mock, Mistake Retest).
 * Never called merely on page load — so new users start cleanly at 0d and earn Day-1 streak on action!
 */
export function recordRealStudyActivity(
  kind: RealStudyActivityKind,
  diagnostic?: EarnedActivityState['diagnosticScore']
): EarnedActivityState {
  const prev = loadEarnedActivityState();
  const today = toLocalDateKey();
  const dateSet = new Set(prev.earnedDates);
  dateSet.add(today);

  const next: EarnedActivityState = {
    ...prev,
    earnedDates: Array.from(dateSet).sort(),
    totalRealActivities: prev.totalRealActivities + 1,
    lastActivityKind: kind,
    lastActivityAtIso: new Date().toISOString(),
    diagnosticScore: diagnostic ?? prev.diagnosticScore,
  };
  saveEarnedActivityState(next);
  return next;
}

export function dismissStreakSavePrompt(): void {
  const prev = loadEarnedActivityState();
  saveEarnedActivityState({ ...prev, dismissedSavePrompt: true });
}

export function getEarnedStreakSummary(state: EarnedActivityState = loadEarnedActivityState()) {
  return computeStudyStreak(state.earnedDates, toLocalDateKey());
}
