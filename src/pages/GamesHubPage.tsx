import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Atom,
  Calculator,
  Gamepad2,
  Gauge,
  Loader2,
  Scale,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeProvider';
import {
  DAILY_GAME_XP_CAP,
  detectGameDeviceProfile,
  getTodayGameXpUsed,
  startFpsAutoGuard,
  type GameExamTrack,
} from '../components/games/gameEngine';

const FormulaRushGame = lazy(() => import('../components/games/FormulaRushGame'));
const PeriodicTableBlitzGame = lazy(() => import('../components/games/PeriodicTableBlitzGame'));
const AssertionReasonArenaGame = lazy(() => import('../components/games/AssertionReasonArenaGame'));
const MentalCalcUnitSprintGame = lazy(() => import('../components/games/MentalCalcUnitSprintGame'));

type GameKey = 'formula' | 'periodic' | 'ar' | 'calc';

const EXAM_TRACKS: GameExamTrack[] = ['All', 'JEE', 'NEET', 'BSEB', 'CBSE'];

function resolveInitialTrack(
  queryTrack: string | null,
  cohortId?: string
): GameExamTrack {
  const q = (queryTrack ?? '').trim().toUpperCase();
  if (q === 'ALL') return 'All';
  if (q === 'JEE') return 'JEE';
  if (q === 'NEET') return 'NEET';
  if (q === 'BSEB') return 'BSEB';
  if (q === 'CBSE') return 'CBSE';

  const c = (cohortId ?? '').toLowerCase();
  if (c.includes('neet')) return 'NEET';
  if (c.includes('bseb') || c.includes('bihar')) return 'BSEB';
  if (c.includes('cbse') || c.includes('board')) return 'CBSE';
  if (c.includes('jee')) return 'JEE';
  return 'All';
}

const GAME_CARDS: Array<{
  id: GameKey;
  title: string;
  subtitle: string;
  badge: string;
  icon: typeof Zap;
}> = [
  {
    id: 'formula',
    title: 'Formula Rush',
    subtitle: '60s missing-variable & equation sprint with streak multiplier',
    badge: 'Physics & Chem',
    icon: Zap,
  },
  {
    id: 'periodic',
    title: 'Periodic Table Blitz',
    subtitle: 'Mobile-chunked s/p/d/f exceptions, diagonal trends & ionization',
    badge: 'Inorganic NCERT',
    icon: Atom,
  },
  {
    id: 'ar',
    title: 'Assertion-Reason Arena',
    subtitle: '3D Apex Arena shield/strike logic duel on NTA & Board A–R traps',
    badge: 'NEET / Boards',
    icon: Scale,
  },
  {
    id: 'calc',
    title: 'Mental Calc & Unit Sprint',
    subtitle: '45s dimensional analysis, pH log tricks, and fast SI conversions',
    badge: 'Speed Drill',
    icon: Calculator,
  },
];

export default function GamesHubPage() {
  const { firebaseUser, profile } = useAuth();
  const { liteMode: globalLiteMode } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const deviceProfile = detectGameDeviceProfile();

  const [selectedGame, setSelectedGame] = useState<GameKey>('formula');
  const [track, setTrack] = useState<GameExamTrack>(() =>
    resolveInitialTrack(searchParams.get('track'), profile?.cohortId)
  );
  const [gameLiteMode, setGameLiteMode] = useState<boolean>(
    () => globalLiteMode || deviceProfile.defaultLiteMode
  );
  const [fps, setFps] = useState<number>(60);
  const [dailyXpUsed, setDailyXpUsed] = useState<number>(() => getTodayGameXpUsed());

  useEffect(() => {
    const paramTrack = searchParams.get('track');
    if (paramTrack) {
      setTrack(resolveInitialTrack(paramTrack, profile?.cohortId));
    }
  }, [searchParams, profile?.cohortId]);

  const handleSelectTrack = (nextTrack: GameExamTrack) => {
    setTrack(nextTrack);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTrack === 'All') {
      nextParams.delete('track');
    } else {
      nextParams.set('track', nextTrack.toLowerCase());
    }
    setSearchParams(nextParams, { replace: true });
  };

  useEffect(() => {
    if (gameLiteMode) return;
    const stop = startFpsAutoGuard((measuredFps, shouldFallback) => {
      setFps(measuredFps);
      if (shouldFallback) {
        setGameLiteMode(true);
      }
    });
    return stop;
  }, [gameLiteMode]);

  const handleXpRecorded = useCallback((_xp: number, _warmup: boolean) => {
    setDailyXpUsed(getTodayGameXpUsed());
  }, []);

  const uid = firebaseUser?.uid ?? 'guest-local';
  const displayName = profile?.displayName || firebaseUser?.displayName || 'Aspirant';
  const username = (profile?.email?.split('@')[0] || 'aspirant').replace(/[^a-z0-9_]/gi, '').toLowerCase();
  const inWarmup = dailyXpUsed >= DAILY_GAME_XP_CAP;

  return (
    <PageLayout>
      <SeoHead
        title="3D Apex Arena — Free JEE & NEET Study Games | Prepskm"
        description="Play 4 fast 60fps JEE, NEET, CBSE & Bihar Board (BSEB) study games: Formula Rush, Periodic Table Blitz, Assertion-Reason Arena, and Mental Calc Sprint."
        canonicalPath="/games"
      />

      <ResponsiveContainer className="py-6 sm:py-8 space-y-6">
        {/* Header */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#22D3EE] inline-flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5" />
                ZERO-BLOAT LAZY STUDY GAMES · DPR CAPPED {deviceProfile.dpr}x
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white">
                Prepskm 3D Apex Arena: Study-Linked Games
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-400 max-w-2xl">
                Built for 4GB RAM Android phones &amp; desktops. Auto-shifts to 2D Lite Mode if FPS drops below 45, and cleanly switches to Warmup Mode (0 XP) after 150 XP/day.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1.5 rounded-xl border font-mono text-xs font-bold ${
                  inWarmup
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-[#059669]/10 border-[#059669]/30 text-[#059669] dark:text-emerald-400'
                }`}
              >
                {inWarmup
                  ? `Warmup Mode (150 / ${DAILY_GAME_XP_CAP} XP)`
                  : `Game XP Today: ${dailyXpUsed} / ${DAILY_GAME_XP_CAP} XP`}
              </span>
              <button
                type="button"
                onClick={() => setGameLiteMode((v) => !v)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 text-xs font-semibold text-[#0F172A] dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Gauge className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#22D3EE]" />
                {gameLiteMode ? '2D Lite Mode ON' : `60fps Canvas (${fps} fps)`}
              </button>
            </div>
          </div>

          {inWarmup && (
            <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/60 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                Daily Game XP cap (150 XP) complete! Keep warming up here or earn up to 1,150+ XP in CBT Mocks &amp; DPPs.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/cbt-mocks"
                  className="min-h-[36px] px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Target className="w-3.5 h-3.5" /> CBT Mocks
                </Link>
                <Link
                  to="/dpp"
                  className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Zap className="w-3.5 h-3.5 text-[#F97316]" /> Chapter DPPs
                </Link>
              </div>
            </div>
          )}

          {/* Sticky Exam Track Filter (All | JEE | NEET | BSEB | CBSE) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              {EXAM_TRACKS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleSelectTrack(t)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    track === t
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#F1F5F9] dark:bg-slate-800 text-[#475569] dark:text-slate-300 hover:bg-[#E2E8F0]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs font-bold">
              <Link
                to="/leaderboard"
                className="text-[#1D4ED8] dark:text-[#22D3EE] hover:underline inline-flex items-center gap-1"
              >
                <Trophy className="w-3.5 h-3.5" />
                XP Leaderboard
              </Link>
              <Link
                to="/arena"
                className="text-[#475569] dark:text-slate-300 hover:underline inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                3D Arena Studio
              </Link>
            </div>
          </div>
        </section>

        {/* 4 Game Selector Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {GAME_CARDS.map((card) => {
            const Icon = card.icon;
            const active = selectedGame === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedGame(card.id)}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                  active
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 dark:border-[#22D3EE]'
                    : 'border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#0F172A] hover:border-[#94A3B8]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-9 h-9 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#22D3EE] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#64748B]">
                    {card.badge}
                  </span>
                </div>
                <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-white mt-3">
                  {card.title}
                </h2>
                <p className="text-xs text-[#475569] dark:text-slate-400 mt-1 leading-relaxed">
                  {card.subtitle}
                </p>
              </button>
            );
          })}
        </section>

        {/* Lazy-Loaded Active Game Stage */}
        <section>
          <Suspense
            fallback={
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#0F172A] p-10 flex items-center justify-center gap-2 text-sm text-[#475569] dark:text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                Loading game module...
              </div>
            }
          >
            {selectedGame === 'formula' && (
              <FormulaRushGame
                key={`formula-${track}`}
                track={track}
                liteMode={gameLiteMode}
                uid={uid}
                username={username}
                displayName={displayName}
                onXpRecorded={handleXpRecorded}
              />
            )}
            {selectedGame === 'periodic' && (
              <PeriodicTableBlitzGame
                key={`periodic-${track}`}
                track={track}
                liteMode={gameLiteMode}
                uid={uid}
                username={username}
                displayName={displayName}
                onXpRecorded={handleXpRecorded}
              />
            )}
            {selectedGame === 'ar' && (
              <AssertionReasonArenaGame
                key={`ar-${track}`}
                track={track}
                liteMode={gameLiteMode}
                uid={uid}
                username={username}
                displayName={displayName}
                onXpRecorded={handleXpRecorded}
              />
            )}
            {selectedGame === 'calc' && (
              <MentalCalcUnitSprintGame
                key={`calc-${track}`}
                track={track}
                liteMode={gameLiteMode}
                uid={uid}
                username={username}
                displayName={displayName}
                onXpRecorded={handleXpRecorded}
              />
            )}
          </Suspense>
        </section>
      </ResponsiveContainer>
    </PageLayout>
  );
}
