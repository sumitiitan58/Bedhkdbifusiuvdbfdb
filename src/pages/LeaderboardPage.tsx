import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Clock,
  Crown,
  Flame,
  Gamepad2,
  Loader2,
  Medal,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import {
  DAILY_IST_XP_CAPS,
  XP_RANK_TIERS,
  fetchLeaderboard,
  loadLocalXpLedger,
  resolveXpTier,
  type LeaderboardPayload,
  type LeaderboardPeriod,
  type LeaderboardTrack,
} from '../services/xpLeaderboardService';
import { playClick } from '../utils/soundEffects';

const TRACKS: LeaderboardTrack[] = ['Overall', 'JEE', 'NEET', 'BSEB', 'CBSE'];

function formatCountdown(targetIso?: string): string {
  if (!targetIso) return 'Monday 00:00 IST';
  const diffMs = new Date(targetIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Resetting soon (IST)';
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  return `${days}d ${hours}h ${mins}m left`;
}

export default function LeaderboardPage() {
  const { firebaseUser, profile } = useAuth();
  const [track, setTrack] = useState<LeaderboardTrack>('Overall');
  const [period, setPeriod] = useState<LeaderboardPeriod>('weekly');
  const [board, setBoard] = useState<LeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdownLabel, setCountdownLabel] = useState<string>('Monday 00:00 IST');

  const ledger = loadLocalXpLedger();
  const myTier = resolveXpTier(ledger.allTimeXp);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetchLeaderboard(track, period)
      .then((data) => {
        if (active) {
          setBoard(data);
          setCountdownLabel(formatCountdown(data.nextWeeklyResetIst));
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [track, period]);

  useEffect(() => {
    if (!board?.nextWeeklyResetIst) return;
    const timer = window.setInterval(() => {
      setCountdownLabel(formatCountdown(board.nextWeeklyResetIst));
    }, 30000);
    return () => window.clearInterval(timer);
  }, [board?.nextWeeklyResetIst]);

  const entries = useMemo(() => board?.entries ?? [], [board?.entries]);
  const podium = useMemo(() => entries.slice(0, 3), [entries]);
  const restEntries = useMemo(() => entries.slice(3, 100), [entries]);
  const myEntry = useMemo(
    () => (firebaseUser ? entries.find((e) => e.uid === firebaseUser.uid) ?? null : null),
    [entries, firebaseUser]
  );

  const dailyBuckets = [
    { label: 'CBT Mocks', earned: ledger.bySource.cbt_mock, cap: DAILY_IST_XP_CAPS.cbt_mock, color: 'bg-[#1D4ED8]' },
    { label: 'Inline DPPs', earned: ledger.bySource.dpp, cap: DAILY_IST_XP_CAPS.dpp, color: 'bg-sky-500' },
    { label: 'Mistake Recovery', earned: ledger.bySource.mistake_recovery, cap: DAILY_IST_XP_CAPS.mistake_recovery, color: 'bg-[#059669]' },
    { label: 'Focus Sprints', earned: ledger.bySource.focus_sprint, cap: DAILY_IST_XP_CAPS.focus_sprint, color: 'bg-indigo-500' },
    { label: 'Study Games (Cap)', earned: ledger.bySource.study_game, cap: DAILY_IST_XP_CAPS.study_game, color: 'bg-rose-600' },
  ];

  const globalCapPct = Math.min(100, Math.round((ledger.total / DAILY_IST_XP_CAPS.global) * 100));

  return (
    <PageLayout>
      <SeoHead
        title="All-India JEE & NEET XP & Mock Leaderboard | Prepskm"
        description="Server-verified All-India XP Leaderboard for JEE, NEET, Bihar Board (BSEB), and CBSE students. Climb 6 rank tiers from Spark to AIR Legend (35,000+ XP)."
        canonicalPath="/leaderboard"
      />

      <ResponsiveContainer className="py-6 sm:py-8 pb-28 space-y-6">
        {/* Header */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#059669]" />
              <span>Server-Verified Anti-Cheat XP Economy · IST Weekly Reset</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-white">
              Prepskm All-India XP &amp; Study Leaderboard
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Mocks &amp; DPPs lead XP earning (up to 1,500 XP/day global IST cap), while Study Games cap cleanly at 150 XP/day.
            </p>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
            <Trophy className="w-8 h-8 text-amber-500 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Your Tier · {profile?.displayName || 'Student'}
              </p>
              <p className="font-display text-lg font-extrabold text-[#0F172A] dark:text-white">
                {myTier.name} ·{' '}
                <span className="font-mono text-[#1D4ED8] dark:text-[#38BDF8]">
                  {ledger.allTimeXp.toLocaleString('en-IN')} XP
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* 6 Rank Tiers Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {XP_RANK_TIERS.map((tier) => {
            const isCurrent = tier.name === myTier.name;
            return (
              <div
                key={tier.id}
                className={`p-3 rounded-xl border ${
                  isCurrent
                    ? 'border-[#1D4ED8] bg-blue-50/80 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                    {tier.name}
                  </span>
                  {isCurrent && <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                </div>
                <p className="font-mono text-[11px] font-bold text-[#1D4ED8] dark:text-[#38BDF8] mt-0.5">
                  {tier.minXp.toLocaleString('en-IN')}+ XP
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                  {tier.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Rankings Panel */}
          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-5">
            {/* Track Filters & Weekly / All-Time Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {TRACKS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      playClick();
                      setTrack(t);
                    }}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      track === t
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#111827] p-1 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'weekly', label: 'Weekly (IST)' },
                    { id: 'all_time', label: 'All-Time' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playClick();
                      setPeriod(p.id);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      period === p.id
                        ? 'bg-white dark:bg-[#1E293B] text-[#1D4ED8] dark:text-[#38BDF8] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {board && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
                <span>
                  Board: <strong className="font-mono">{board.boardId}</strong> (60s edge cache)
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#1D4ED8] dark:text-[#38BDF8]">
                  <Clock className="w-3.5 h-3.5" />
                  {period === 'weekly' ? `IST Reset: ${countdownLabel}` : 'Cumulative All-Time Board'}
                </span>
              </div>
            )}

            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
                <span className="text-sm font-semibold">Loading {track} rankings…</span>
              </div>
            ) : error ? (
              <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm">
                {error}
              </div>
            ) : entries.length === 0 ? (
              <div className="py-12 px-4 text-center rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
                <Trophy className="w-9 h-9 text-amber-500 mx-auto" />
                <p className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                  Be the First #{track} Topper This Week!
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Complete a CBT Mock, Chapter DPP, Mistake Re-test, Focus Sprint, or 60fps Study Game to claim #1 on the verified {track} board.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Link
                    to="/cbt-mocks"
                    className="min-h-[40px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Target className="w-3.5 h-3.5" /> Start CBT Mock (+180 XP)
                  </Link>
                  <Link
                    to="/games"
                    className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-[#F97316]" /> Play Study Games
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Top-3 Podium Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {podium.map((entry, idx) => {
                    const isFirst = idx === 0;
                    const isMe = firebaseUser?.uid === entry.uid;
                    const ringClass = isFirst
                      ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/25'
                      : idx === 1
                        ? 'border-slate-300 dark:border-slate-600 bg-slate-50/80 dark:bg-slate-900/60'
                        : 'border-orange-300 dark:border-orange-800 bg-orange-50/60 dark:bg-orange-950/20';
                    return (
                      <div
                        key={`podium-${entry.uid}-${entry.rank}`}
                        className={`rounded-2xl border p-4 space-y-2 ${ringClass}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-[#0F172A] dark:text-white">
                            {isFirst ? (
                              <Crown className="w-4 h-4 text-amber-500" />
                            ) : (
                              <Medal className="w-4 h-4 text-slate-500" />
                            )}
                            #{entry.rank}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/80 dark:bg-slate-800 text-[#0F172A] dark:text-slate-200">
                            {entry.tier}
                          </span>
                        </div>
                        <div>
                          <p className="font-display text-sm font-extrabold text-[#0F172A] dark:text-white truncate">
                            {entry.displayName} {isMe && '(You)'}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 truncate">
                            @{entry.username} · {entry.track}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <span className="font-mono text-sm font-extrabold text-[#1D4ED8] dark:text-[#38BDF8]">
                            {entry.xp.toLocaleString('en-IN')} XP
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                            <Flame className="w-3.5 h-3.5" />
                            {entry.streakDays}d
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* #4-#100 Rankings List */}
                {restEntries.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-2">Rank</th>
                          <th className="py-2.5 px-2">Student</th>
                          <th className="py-2.5 px-2">Track</th>
                          <th className="py-2.5 px-2">Tier</th>
                          <th className="py-2.5 px-2 text-right">Streak</th>
                          <th className="py-2.5 px-2 text-right">XP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                        {restEntries.map((row) => {
                          const isMe = firebaseUser?.uid === row.uid;
                          return (
                            <tr
                              key={`${row.uid}-${row.rank}`}
                              className={
                                isMe
                                  ? 'bg-blue-50/70 dark:bg-blue-950/30 font-bold'
                                  : 'hover:bg-slate-50 dark:hover:bg-[#111827]'
                              }
                            >
                              <td className="py-3 px-2 font-mono font-extrabold text-[#0F172A] dark:text-white">
                                #{row.rank}
                              </td>
                              <td className="py-3 px-2">
                                <p className="font-bold text-[#0F172A] dark:text-white leading-tight">
                                  {row.displayName} {isMe && '(You)'}
                                </p>
                                <p className="text-xs font-mono text-slate-500">@{row.username}</p>
                              </td>
                              <td className="py-3 px-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                                {row.track}
                              </td>
                              <td className="py-3 px-2">
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-slate-200">
                                  {row.tier}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-right font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                                <span className="inline-flex items-center gap-1">
                                  <Flame className="w-3.5 h-3.5" />
                                  {row.streakDays}d
                                </span>
                              </td>
                              <td className="py-3 px-2 text-right font-mono font-extrabold text-[#1D4ED8] dark:text-[#38BDF8]">
                                {row.xp.toLocaleString('en-IN')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Sidebar: Daily IST Anti-Cheat Caps */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                  Today’s IST XP Caps
                </h2>
                <span className="font-mono text-xs font-extrabold text-[#059669]">
                  {ledger.total} / {DAILY_IST_XP_CAPS.global} XP
                </span>
              </div>

              <div className="space-y-3">
                {dailyBuckets.map((b) => {
                  const pct = Math.min(100, Math.round((b.earned / b.cap) * 100));
                  return (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[#0F172A] dark:text-slate-200">{b.label}</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {b.earned} / {b.cap} XP
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full ${b.color} rounded-full`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
                Streak Bonus adds +10% to +25% XP on verified Mocks, DPPs, and Mistake Recovery. Study Games switch cleanly into Warmup Mode once 150 XP/day is earned.
              </p>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  to="/cbt-mocks"
                  className="min-h-[44px] px-3 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>CBT Mocks</span>
                </Link>
                <Link
                  to="/games"
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Gamepad2 className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Study Games</span>
                </Link>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#1D4ED8]" />
                <span>Anti-Cheat Verification Active</span>
              </p>
              <ul className="space-y-1 list-disc pl-4">
                <li>CBT Mocks: Min 30% attempted &amp; ≥15s/Q</li>
                <li>Inline DPPs: Idempotent key &amp; ≥8s/Q</li>
                <li>Mistake Recovery: 24h cooldown + verified re-test</li>
                <li>Focus Sprints: ≥90% elapsed duration verified</li>
                <li>Study Games: Min 45s + ≥60% accuracy, 150 XP/day cap</li>
              </ul>
            </div>
          </div>
        </div>
      </ResponsiveContainer>

      {/* Sticky Bottom "Your Standing" Bar with Daily XP Cap Meter */}
      <div className="fixed bottom-16 lg:bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-[#1D4ED8] text-white font-mono text-xs font-extrabold">
              {myEntry ? `#${myEntry.rank}` : 'Unranked'}
            </span>
            <div>
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-white leading-tight">
                Your Standing · {myTier.name} ({ledger.weeklyXp.toLocaleString('en-IN')} wk / {ledger.allTimeXp.toLocaleString('en-IN')} total XP)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Daily IST Cap: {ledger.total} / {DAILY_IST_XP_CAPS.global} XP ({globalCapPct}%) · Games {ledger.bySource.study_game}/{DAILY_IST_XP_CAPS.study_game} XP
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-56">
            <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#059669] rounded-full transition-all"
                style={{ width: `${globalCapPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-bold text-[#059669] shrink-0">
              {globalCapPct}%
            </span>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
