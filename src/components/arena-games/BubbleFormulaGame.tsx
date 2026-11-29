import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Coins, Flame, Play, RotateCcw, Settings2, Sparkles, Trophy } from 'lucide-react';
import { ApexFullscreenShell, type ControlHintItem } from './ApexFullscreenShell';
import {
  createBubbleGameState,
  getBubbleRankForScore,
  loadBubbleBestRecord,
  saveBubbleBestRecord,
  stepBubblePhysics,
  tapFormulaBubble,
  type BubbleBestRecord,
  type BubbleGameState,
} from '../../utils/bubbleFormulaLogic';
import {
  CURRICULUM_CHAPTERS,
  loadCurriculumSettings,
  saveCurriculumSettings,
  type CurriculumSettings,
} from '../../utils/curriculumFilterLogic';
import { enqueueOfflineProgress } from '../../utils/offlineSyncManager';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface BubbleFormulaGameProps {
  onBack: () => void;
  /** Optional callback to credit earned Empire Coins directly back into 3D Empire Builder */
  onEarnEmpireCoins?: (coins: number, bestRankTitle: string) => void;
}

const BUBBLE_CONTROLS: ControlHintItem[] = [
  { keys: 'Tap / Click Bubble', action: 'Pop the formula matching the displayed value' },
  { keys: 'Wrong Tap', action: 'Drops the bubble rapidly — bottom touch triggers Game Over!' },
  { keys: 'Esc', action: 'Pause / Curriculum Settings / Exit' },
];

export function BubbleFormulaGame({ onBack, onEarnEmpireCoins }: BubbleFormulaGameProps) {
  const [curriculum, setCurriculum] = useState<CurriculumSettings>(() => loadCurriculumSettings());
  const [showChapterFilter, setShowChapterFilter] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [bestRecord, setBestRecord] = useState<BubbleBestRecord>(() => loadBubbleBestRecord());
  const [game, setGame] = useState<BubbleGameState>(() =>
    createBubbleGameState(loadCurriculumSettings().selectedChapterIds)
  );
  const creditedCoinsRef = useRef(0);

  const rankTier = getBubbleRankForScore(game.score);

  const handleStart = useCallback(() => {
    creditedCoinsRef.current = 0;
    const fresh = createBubbleGameState(curriculum.selectedChapterIds);
    setGame({ ...fresh, status: 'playing' });
    setIsPaused(false);
    if (audioEnabled) playClick();
  }, [curriculum.selectedChapterIds, audioEnabled]);

  // Physics loop for floating & dropping bubbles
  useEffect(() => {
    if (game.status !== 'playing' || isPaused || showChapterFilter) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      setGame((prev) => stepBubblePhysics(prev, dt));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [game.status, isPaused, showChapterFilter]);

  // Persist highest rank & sync coins when game ends
  useEffect(() => {
    if (game.status !== 'gameover') return;
    const updatedBest = saveBubbleBestRecord(game.score, game.streak);
    setBestRecord(updatedBest);
    const deltaCoins = game.coinsEarned - creditedCoinsRef.current;
    if (deltaCoins > 0) {
      creditedCoinsRef.current = game.coinsEarned;
      onEarnEmpireCoins?.(deltaCoins, updatedBest.highestRankTitle);
    }
    enqueueOfflineProgress('bubble-rank', `Bubble Formula: ${updatedBest.highestRankTitle}`, {
      score: game.score,
      rank: updatedBest.highestRankTitle,
      coinsEarned: game.coinsEarned,
    });
  }, [game.status, game.score, game.streak, game.coinsEarned, onEarnEmpireCoins]);

  const handleBubbleTap = (bubbleId: string) => {
    if (game.status !== 'playing' || isPaused) return;
    setGame((prev) => {
      const next = tapFormulaBubble(prev, bubbleId, curriculum.selectedChapterIds);
      if (audioEnabled) {
        if (next.lastEvent === 'pop') playSuccess();
        else playClick();
      }
      return next;
    });
  };

  const toggleChapter = (chapterId: string) => {
    setCurriculum((prev) => {
      const exists = prev.selectedChapterIds.includes(chapterId);
      const nextIds = exists
        ? prev.selectedChapterIds.filter((id) => id !== chapterId)
        : [...prev.selectedChapterIds, chapterId];
      const next: CurriculumSettings = { ...prev, selectedChapterIds: nextIds, gradePreset: 'all' };
      saveCurriculumSettings(next);
      return next;
    });
  };

  const handleFlushSave = () => {
    if (game.score > 0) {
      const updated = saveBubbleBestRecord(game.score, game.streak);
      setBestRecord(updated);
    }
    const deltaCoins = game.coinsEarned - creditedCoinsRef.current;
    if (deltaCoins > 0) {
      creditedCoinsRef.current = game.coinsEarned;
      onEarnEmpireCoins?.(deltaCoins, getBubbleRankForScore(game.score).title);
    }
  };

  return (
    <ApexFullscreenShell
      gameTitle="Bubble Formula Rush"
      accentHex="#22D3EE"
      audioEnabled={audioEnabled}
      onToggleAudio={() => setAudioEnabled((a) => !a)}
      controlsHelp={BUBBLE_CONTROLS}
      externalPaused={isPaused}
      onPauseChange={setIsPaused}
      onFlushSave={handleFlushSave}
      onExit={onBack}
      hideFloatingPauseButton
    >
      <div
        data-testid="bubble-formula-arena"
        className="relative flex-1 flex flex-col w-full h-full bg-[#060B18] overflow-hidden select-none"
      >
        {/* Minimal Top HUD */}
        <div className="shrink-0 z-20 px-3 py-2 bg-[#0B1224] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPaused(true)}
              className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
            >
              Menu
            </button>
            <span className="font-mono text-xs font-bold text-[#22D3EE] tabular-nums">
              {game.score} pts
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-xs font-bold text-[#C6FF00] inline-flex items-center gap-1 tabular-nums">
              <Coins className="w-3.5 h-3.5" />+{game.coinsEarned}
            </span>
            <span className="text-slate-600 hidden sm:inline">·</span>
            <span
              className="text-xs font-bold hidden sm:inline-flex items-center gap-1"
              style={{ color: rankTier.badgeHex }}
            >
              <Award className="w-3.5 h-3.5" />
              {rankTier.title}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-amber-300 inline-flex items-center gap-1 tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              {game.streak}×
            </span>
            <button
              type="button"
              onClick={() => setShowChapterFilter((v) => !v)}
              className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span>
                {curriculum.selectedChapterIds.length === 0
                  ? 'All Chapters'
                  : `${curriculum.selectedChapterIds.length} Ch`}
              </span>
            </button>
            <span className="hidden md:inline-flex items-center gap-1 text-xs font-mono text-slate-400">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Best: {bestRecord.highestRankTitle}
            </span>
          </div>
        </div>

        {/* Target Displayed Value Banner */}
        <div className="shrink-0 z-20 px-4 py-2.5 bg-[#091229] border-b border-[#22D3EE]/25 text-center">
          <div className="text-[11px] font-mono text-[#22D3EE]">
            {game.currentPrompt.subject} · {game.currentPrompt.topic} · Round {game.round}
          </div>
          <h2
            data-testid="bubble-target-value"
            className="font-display text-base sm:text-xl font-bold text-white mt-0.5"
          >
            {game.currentPrompt.displayedValue}
          </h2>
        </div>

        {/* Interactive Floating Bubbles Playfield */}
        <div className="relative flex-1 w-full min-h-0 overflow-hidden bg-gradient-to-b from-[#071126] via-[#060B18] to-[#1A0A14]">
          {/* Danger Floor Line (Bottom Game-Over Threshold) */}
          <div
            style={{ top: `${game.dangerFloorPct}%` }}
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-rose-500/80 bg-rose-600/15 bottom-0 flex items-center justify-center"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-rose-300">
              Danger Floor — Do Not Let a Bubble Touch Bottom
            </span>
          </div>

          {/* Floating Formula Bubbles */}
          {game.status === 'playing' &&
            game.bubbles.map((bubble) => (
              <button
                key={bubble.id}
                type="button"
                data-testid={bubble.isCorrect ? 'bubble-correct' : 'bubble-wrong'}
                onClick={() => handleBubbleTap(bubble.id)}
                style={{
                  left: `${bubble.xPct}%`,
                  top: `${bubble.yPct}%`,
                  transform: 'translate3d(-50%, -50%, 0)',
                }}
                className={`absolute min-w-[116px] min-h-[116px] sm:min-w-[132px] sm:min-h-[132px] px-3 rounded-full flex items-center justify-center text-center font-mono text-xs sm:text-sm font-black transition-colors cursor-pointer shadow-2xl ${
                  bubble.dropping
                    ? 'bg-rose-600/90 border-2 border-rose-300 text-white shadow-[0_0_24px_rgba(244,63,94,0.65)]'
                    : 'bg-[#0E2447]/92 hover:bg-[#143466] border-2 border-[#22D3EE]/80 text-[#F8FAFC] shadow-[0_0_24px_rgba(34,211,238,0.28)]'
                }`}
              >
                <span className="leading-snug">{bubble.formula}</span>
              </button>
            ))}

          {/* Live Feedback Strip */}
          {game.status === 'playing' && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-xl bg-[#0B1224]/90 border border-white/10 text-xs font-semibold text-slate-200 max-w-[90%] truncate">
              {game.lastFeedback}
            </div>
          )}

          {/* Ready / Start Overlay */}
          {game.status === 'ready' && (
            <div className="absolute inset-0 z-30 bg-[#050811]/88 flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-2xl bg-[#0F172A] border border-[#22D3EE]/40 p-6 text-center space-y-4 shadow-2xl">
                <Sparkles className="w-10 h-10 text-[#22D3EE] mx-auto" />
                <h3 className="font-display text-2xl font-bold text-white">Bubble Formula Rush</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Match the displayed physical value to the right floating formula bubble. Wrong taps drop the bubble sharply—if any bubble hits the floor, it&apos;s Game Over!
                </p>
                <div className="p-3 rounded-xl bg-[#070E1D] border border-white/10 flex items-center justify-around text-xs font-mono">
                  <div>
                    <div className="text-slate-400">Highest Rank</div>
                    <div className="font-bold text-[#C6FF00] mt-0.5">{bestRecord.highestRankTitle}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Best Score</div>
                    <div className="font-bold text-white mt-0.5 tabular-nums">{bestRecord.highestScore}</div>
                  </div>
                </div>
                <button
                  type="button"
                  data-start="true"
                  data-testid="bubble-start-btn"
                  onClick={handleStart}
                  className="w-full min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Popping Formulas
                </button>
              </div>
            </div>
          )}

          {/* Game Over Summary with Highest Rank */}
          {game.status === 'gameover' && (
            <div
              data-testid="bubble-gameover-modal"
              className="absolute inset-0 z-30 bg-[#050811]/90 flex items-center justify-center p-4"
            >
              <div className="w-full max-w-md rounded-2xl bg-[#0F172A] border border-rose-500/50 p-6 text-center space-y-4 shadow-2xl">
                <Trophy className="w-11 h-11 text-amber-400 mx-auto" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">Game Over</h3>
                  <p className="text-xs text-rose-300 mt-1">{game.lastFeedback}</p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-[#070E1D] border border-white/10">
                    <div className="text-slate-400">Score</div>
                    <div className="font-bold text-white text-base tabular-nums">{game.score}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#070E1D] border border-white/10">
                    <div className="text-slate-400">Rank</div>
                    <div className="font-bold text-[#22D3EE] truncate">{rankTier.title}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#070E1D] border border-white/10">
                    <div className="text-slate-400">Coins</div>
                    <div className="font-bold text-[#C6FF00] text-base tabular-nums">+{game.coinsEarned}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200 font-semibold">
                  All-Time Highest Rank: {bestRecord.highestRankTitle} ({bestRecord.highestScore} pts)
                </div>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={handleStart}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
                  >
                    Exit
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Curriculum Chapter Filter Drawer */}
          {showChapterFilter && (
            <div className="absolute inset-0 z-40 bg-[#050811]/88 flex items-center justify-center p-4">
              <div className="w-full max-w-lg max-h-[85%] overflow-y-auto rounded-2xl bg-[#0F172A] border border-[#22D3EE]/40 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-white">
                    Curriculum Chapter Filter
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowChapterFilter(false)}
                    className="px-3 py-1 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                <p className="text-xs text-slate-400">
                  Pick chapters to tailor Bubble Formulas &amp; 3D Empire questions. Leave empty to practice all JEE/NEET chapters.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CURRICULUM_CHAPTERS.map((ch) => {
                    const active = curriculum.selectedChapterIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleChapter(ch.id)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                          active
                            ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-white font-bold'
                            : 'bg-[#0B1120] border-white/10 text-slate-300'
                        }`}
                      >
                        <div>{ch.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {ch.subject} · {ch.gradeTrack}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ApexFullscreenShell>
  );
}
