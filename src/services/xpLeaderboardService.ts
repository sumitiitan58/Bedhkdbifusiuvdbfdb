import { auth } from '../firebase/config';

export type LeaderboardTrack = 'Overall' | 'JEE' | 'NEET' | 'BSEB' | 'CBSE';
export type LeaderboardPeriod = 'weekly' | 'all_time';

export type XpActivitySource =
  | 'cbt_mock'
  | 'dpp'
  | 'mistake_recovery'
  | 'focus_sprint'
  | 'study_game';

export interface XpRankTier {
  id: string;
  name: 'Spark' | 'Scholar' | 'Contender' | 'Vanguard' | 'Topper' | 'AIR Legend';
  minXp: number;
  badgeColor: string;
  description: string;
}

export const XP_RANK_TIERS: XpRankTier[] = [
  { id: 'spark', name: 'Spark', minXp: 0, badgeColor: 'bg-slate-100 text-slate-700', description: 'Starting your daily streak' },
  { id: 'scholar', name: 'Scholar', minXp: 1000, badgeColor: 'bg-sky-100 text-sky-800', description: 'Consistent notes & DPPs' },
  { id: 'contender', name: 'Contender', minXp: 3500, badgeColor: 'bg-blue-100 text-blue-800', description: 'Weekly mock test challenger' },
  { id: 'vanguard', name: 'Vanguard', minXp: 8500, badgeColor: 'bg-indigo-100 text-indigo-800', description: 'High-accuracy problem solver' },
  { id: 'topper', name: 'Topper', minXp: 17500, badgeColor: 'bg-amber-100 text-amber-800', description: 'Top 5% exam pace & recovery' },
  { id: 'air-legend', name: 'AIR Legend', minXp: 35000, badgeColor: 'bg-emerald-100 text-emerald-800', description: '35,000+ XP elite AIR benchmark' },
];

export const DAILY_IST_XP_CAPS: Record<XpActivitySource | 'global', number> = {
  global: 1500,
  cbt_mock: 750,
  dpp: 400,
  mistake_recovery: 250,
  focus_sprint: 200,
  study_game: 150,
};

export function resolveXpTier(totalXp: number): XpRankTier {
  let matched = XP_RANK_TIERS[0];
  for (const tier of XP_RANK_TIERS) {
    if (totalXp >= tier.minXp) matched = tier;
  }
  return matched;
}

export function getIstDateKey(now: Date = new Date()): string {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export interface LocalDailyXpLedger {
  istDate: string;
  total: number;
  bySource: Record<XpActivitySource, number>;
  allTimeXp: number;
  weeklyXp: number;
}

const LOCAL_XP_KEY = 'prepskm_xp_ledger_v2';

export function loadLocalXpLedger(): LocalDailyXpLedger {
  const todayIst = getIstDateKey();
  const empty: LocalDailyXpLedger = {
    istDate: todayIst,
    total: 0,
    bySource: {
      cbt_mock: 0,
      dpp: 0,
      mistake_recovery: 0,
      focus_sprint: 0,
      study_game: 0,
    },
    allTimeXp: 0,
    weeklyXp: 0,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(LOCAL_XP_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalDailyXpLedger>;
    if (parsed.istDate !== todayIst) {
      return {
        ...empty,
        allTimeXp: parsed.allTimeXp ?? 0,
        weeklyXp: parsed.weeklyXp ?? 0,
      };
    }
    return {
      istDate: todayIst,
      total: parsed.total ?? 0,
      bySource: { ...empty.bySource, ...(parsed.bySource ?? {}) },
      allTimeXp: parsed.allTimeXp ?? 0,
      weeklyXp: parsed.weeklyXp ?? 0,
    };
  } catch {
    return empty;
  }
}

export function saveLocalXpLedger(ledger: LocalDailyXpLedger): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_XP_KEY, JSON.stringify(ledger));
  } catch {
    // ignore
  }
}

export interface AwardXpRequest {
  uid: string;
  displayName: string;
  username?: string;
  track: LeaderboardTrack;
  source: XpActivitySource;
  requestedXp: number;
  eventKey: string;
  elapsedSeconds: number;
  accuracyPercent?: number;
  streakDays?: number;
}

export interface AwardXpResponse {
  awardedXp: number;
  warmupMode: boolean;
  dailySourceTotal: number;
  dailySourceCap: number;
  dailyGlobalTotal: number;
  dailyGlobalCap: number;
  allTimeXp: number;
  weeklyXp: number;
  tierName: XpRankTier['name'];
  reason?: string;
}

/**
 * Awards XP through server-verified POST /api/xp/award enforcing IST daily caps
 * (Global 1,500/day, CBT 750, DPP 400, Mistakes 250, Sprints 200, Games 150) + anti-cheat checks.
 */
export async function awardVerifiedXp(payload: AwardXpRequest): Promise<AwardXpResponse> {
  const local = loadLocalXpLedger();
  const sourceCap = DAILY_IST_XP_CAPS[payload.source];
  const globalCap = DAILY_IST_XP_CAPS.global;

  try {
    const idToken = auth.currentUser
      ? await auth.currentUser.getIdToken().catch(() => null)
      : null;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const res = await fetch('/api/xp/award', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as AwardXpResponse;
      const next: LocalDailyXpLedger = {
        istDate: getIstDateKey(),
        total: data.dailyGlobalTotal,
        bySource: {
          ...local.bySource,
          [payload.source]: data.dailySourceTotal,
        },
        allTimeXp: Math.max(local.allTimeXp, data.allTimeXp),
        weeklyXp: Math.max(local.weeklyXp, data.weeklyXp),
      };
      saveLocalXpLedger(next);
      return data;
    }
  } catch {
    // Fallback to local cap enforcement if offline
  }

  const remainingSource = Math.max(0, sourceCap - local.bySource[payload.source]);
  const remainingGlobal = Math.max(0, globalCap - local.total);
  const clamped = Math.max(0, Math.min(payload.requestedXp, remainingSource, remainingGlobal));
  const warmupMode = clamped === 0 && remainingSource === 0;

  const updated: LocalDailyXpLedger = {
    istDate: getIstDateKey(),
    total: local.total + clamped,
    bySource: {
      ...local.bySource,
      [payload.source]: local.bySource[payload.source] + clamped,
    },
    allTimeXp: local.allTimeXp + clamped,
    weeklyXp: local.weeklyXp + clamped,
  };
  saveLocalXpLedger(updated);

  return {
    awardedXp: clamped,
    warmupMode,
    dailySourceTotal: updated.bySource[payload.source],
    dailySourceCap: sourceCap,
    dailyGlobalTotal: updated.total,
    dailyGlobalCap: globalCap,
    allTimeXp: updated.allTimeXp,
    weeklyXp: updated.weeklyXp,
    tierName: resolveXpTier(updated.allTimeXp).name,
    reason: warmupMode ? 'Daily XP cap reached — switched to Warmup Mode!' : undefined,
  };
}

export interface LeaderboardEntry {
  rank: number;
  uid: string;
  displayName: string;
  username: string;
  track: LeaderboardTrack;
  xp: number;
  tier: XpRankTier['name'];
  streakDays: number;
  accuracyPercent: number;
}

export interface LeaderboardPayload {
  boardId: string;
  track: LeaderboardTrack;
  period: LeaderboardPeriod;
  updatedAtIso: string;
  nextWeeklyResetIst: string;
  entries: LeaderboardEntry[];
}

export async function fetchLeaderboard(
  track: LeaderboardTrack,
  period: LeaderboardPeriod
): Promise<LeaderboardPayload> {
  const res = await fetch(
    `/api/leaderboard?track=${encodeURIComponent(track)}&period=${encodeURIComponent(period)}`
  );
  if (!res.ok) {
    throw new Error('Could not load leaderboard.');
  }
  return (await res.json()) as LeaderboardPayload;
}
