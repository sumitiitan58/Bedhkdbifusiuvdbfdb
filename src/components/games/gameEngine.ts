import { awardVerifiedXp, type AwardXpResponse, type LeaderboardTrack } from '../../services/xpLeaderboardService';
import { recordRealStudyActivity } from '../../utils/earnedStreak';

export type GameExamTrack = 'All' | 'JEE' | 'NEET' | 'BSEB' | 'CBSE';

export interface GameMissedItem {
  id: string;
  subject: string;
  chapter: string;
  question: string;
  yourAnswer: string;
  correctAnswer: string;
  note?: string;
}

export interface GameDeviceProfile {
  dpr: number;
  isLowRamAndroid: boolean;
  defaultLiteMode: boolean;
}

export function detectGameDeviceProfile(): GameDeviceProfile {
  if (typeof window === 'undefined') {
    return { dpr: 1, isLowRamAndroid: false, defaultLiteMode: false };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const deviceMemory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;
  const isAndroid = /android/i.test(navigator.userAgent);
  const isLowRamAndroid = isAndroid && deviceMemory <= 4;
  const rawDpr = window.devicePixelRatio || 1;
  const dpr = isLowRamAndroid ? 1.0 : Math.min(1.5, rawDpr);
  const defaultLiteMode = Boolean(isLowRamAndroid || nav.connection?.saveData);
  return { dpr, isLowRamAndroid, defaultLiteMode };
}

/**
 * Lightweight 60fps requestAnimationFrame monitor that triggers 2D Lite Mode
 * automatically if frame rate drops below 45fps over a sustained 2-second window.
 */
export function startFpsAutoGuard(onStats: (fps: number, shouldFallbackLite: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  let rafId = 0;
  let frames = 0;
  let lastTick = performance.now();
  let lowFpsStrikes = 0;

  const loop = (now: number) => {
    frames += 1;
    const elapsed = now - lastTick;
    if (elapsed >= 1000) {
      const fps = Math.round((frames * 1000) / elapsed);
      if (fps < 45) {
        lowFpsStrikes += 1;
      } else {
        lowFpsStrikes = 0;
      }
      onStats(fps, lowFpsStrikes >= 2);
      frames = 0;
      lastTick = now;
    }
    rafId = window.requestAnimationFrame(loop);
  };

  rafId = window.requestAnimationFrame(loop);
  return () => window.cancelAnimationFrame(rafId);
}

const DAILY_GAME_XP_KEY = 'prepskm_game_daily_xp_v1';
export const DAILY_GAME_XP_CAP = 150;

function getIstDateKey(): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function getTodayGameXpUsed(): number {
  try {
    const raw = window.localStorage.getItem(DAILY_GAME_XP_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; xp?: number };
    if (parsed.date !== getIstDateKey()) return 0;
    return Math.max(0, Math.min(DAILY_GAME_XP_CAP, Number(parsed.xp) || 0));
  } catch {
    return 0;
  }
}

export function mapGameTrackToLeaderboardTrack(track: GameExamTrack): LeaderboardTrack {
  return track === 'All' ? 'Overall' : track;
}

export async function recordStudyGameCompletion(params: {
  uid: string;
  username: string;
  displayName: string;
  track: GameExamTrack;
  gameId: string;
  correctCount: number;
  totalQuestions: number;
  elapsedSeconds: number;
}): Promise<{
  xpAwarded: number;
  warmupMode: boolean;
  accuracyPercent: number;
  dailyGameXpUsed: number;
  reason?: string;
  serverResult?: AwardXpResponse;
}> {
  recordRealStudyActivity('dpp');
  const usedBefore = getTodayGameXpUsed();
  const remaining = Math.max(0, DAILY_GAME_XP_CAP - usedBefore);
  const accuracyPercent =
    params.totalQuestions > 0 ? Math.round((params.correctCount / params.totalQuestions) * 100) : 0;

  if (remaining <= 0) {
    return {
      xpAwarded: 0,
      warmupMode: true,
      accuracyPercent,
      dailyGameXpUsed: DAILY_GAME_XP_CAP,
      reason: 'Daily 150 XP game cap reached — Warmup Mode active.',
    };
  }

  // Anti-cheat & Blueprint economy: 15 XP base + up to 15 XP accuracy scaling (requires >= 60% accuracy)
  if (accuracyPercent < 60) {
    return {
      xpAwarded: 0,
      warmupMode: false,
      accuracyPercent,
      dailyGameXpUsed: usedBefore,
      reason: 'Score 60% or higher accuracy to earn verified Study Game XP.',
    };
  }

  const rawEarn = Math.min(30, 15 + Math.round(((accuracyPercent - 60) / 40) * 15));
  const targetAward = Math.min(remaining, rawEarn);

  const serverResult = await awardVerifiedXp({
    uid: params.uid,
    username: params.username,
    displayName: params.displayName,
    track: mapGameTrackToLeaderboardTrack(params.track),
    source: 'study_game',
    requestedXp: targetAward,
    elapsedSeconds: Math.max(15, params.elapsedSeconds),
    accuracyPercent,
    eventKey: `${params.gameId}_${Date.now()}`,
  });

  const awarded = serverResult.awardedXp;
  const nextUsed = Math.min(DAILY_GAME_XP_CAP, usedBefore + awarded);
  try {
    window.localStorage.setItem(
      DAILY_GAME_XP_KEY,
      JSON.stringify({ date: getIstDateKey(), xp: nextUsed })
    );
  } catch {
    // ignore
  }

  return {
    xpAwarded: awarded,
    warmupMode: serverResult.warmupMode || nextUsed >= DAILY_GAME_XP_CAP,
    accuracyPercent,
    dailyGameXpUsed: nextUsed,
    reason: serverResult.reason,
    serverResult,
  };
}
