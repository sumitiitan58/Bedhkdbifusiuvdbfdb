import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import {
  DESI_MNEMONIC_VAULT,
  SKIP_SKILL_EGO_TRAPS,
  SPOT_THE_ERROR_CARDS,
  SYLLABUS_ROI_BENCHMARKS,
  UNIVERSAL_BLUEPRINT_QUESTIONS,
} from '../data/globalBlueprintData';
import { usePlatformData } from '../context/PlatformDataContext';
import { extractMistakeEntries } from '../utils/testAnalysisEngine';
import { playClick, playSuccess } from '../utils/soundEffects';

type LabTabId =
  | 'elim-5050'
  | 'option-hack'
  | 'skip-skill'
  | 'spot-error'
  | 'recovery'
  | 'feynman'
  | 'roi-mnemonics';

const LAB_TABS: Array<{ id: LabTabId; label: string; badge: string }> = [
  { id: 'elim-5050', label: '50-50 Elimination', badge: '20s' },
  { id: 'option-hack', label: 'Solve Without Solving', badge: '15s' },
  { id: 'skip-skill', label: 'Skip-Skill Ego-Trap', badge: '15s' },
  { id: 'spot-error', label: 'Spot the Error', badge: '30s' },
  { id: 'recovery', label: '-15 Recovery', badge: 'Climb +40' },
  { id: 'feynman', label: 'Reverse-Feynman AI', badge: 'Diamond' },
  { id: 'roi-mnemonics', label: 'Marks/Hr ROI & Vault', badge: 'Radar' },
];

const TUKKA_TRACK_LABELS: Record<string, string> = {
  JEE_MAIN: 'JEE Main',
  JEE_ADVANCED: 'JEE Advanced',
  NEET_UG: 'NEET UG',
  CBSE_BOARD: 'Class 12 Board',
  BSEB_BOARD: 'Bihar Board',
};

function formatTukkaTracks(tracks: string[]): string {
  const valid = tracks
    .filter((t) => Boolean(TUKKA_TRACK_LABELS[t]))
    .map((t) => TUKKA_TRACK_LABELS[t]);
  return (valid.length > 0 ? valid : ['JEE Main', 'NEET UG']).join(' / ');
}

export default function TukkaLabPage() {
  const { attempts, questions } = usePlatformData();
  const [activeTab, setActiveTab] = useState<LabTabId>('elim-5050');

  // 1. 50-50 Elimination Trainer (Cross out 2 impossible options in 20s — gated until user starts)
  const [elimStarted, setElimStarted] = useState<boolean>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1'
  );
  const [elimIdx, setElimIdx] = useState(0);
  const [crossedKeys, setCrossedKeys] = useState<string[]>([]);
  const [elimSubmitted, setElimSubmitted] = useState(false);
  const [elimTimer, setElimTimer] = useState(20);
  const [elimScore, setElimScore] = useState({ hits: 0, total: 0 });

  const currentElimQ = UNIVERSAL_BLUEPRINT_QUESTIONS[elimIdx % UNIVERSAL_BLUEPRINT_QUESTIONS.length];

  useEffect(() => {
    if (activeTab !== 'elim-5050' || !elimStarted || elimSubmitted) return;
    if (elimTimer <= 0) {
      setElimSubmitted(true);
      return;
    }
    const id = window.setTimeout(() => setElimTimer((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [activeTab, elimStarted, elimSubmitted, elimTimer]);

  const toggleCrossOption = (key: string) => {
    if (elimSubmitted) return;
    playClick();
    setCrossedKeys((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 2) return [prev[1], key];
      return [...prev, key];
    });
  };

  const handleLockElimination = () => {
    if (crossedKeys.length !== 2 || elimSubmitted) return;
    const survivedCorrect = !crossedKeys.includes(currentElimQ.correctKey);
    if (survivedCorrect) playSuccess();
    else playClick();
    setElimSubmitted(true);
    setElimScore((prev) => ({
      hits: prev.hits + (survivedCorrect ? 1 : 0),
      total: prev.total + 1,
    }));
  };

  const nextElimQuestion = () => {
    playClick();
    setElimIdx((i) => (i + 1) % UNIVERSAL_BLUEPRINT_QUESTIONS.length);
    setCrossedKeys([]);
    setElimSubmitted(false);
    setElimTimer(20);
  };

  // 2. Solve Without Solving (Option-Hacking)
  const [hackIdx, setHackIdx] = useState(0);
  const [hackPicked, setHackPicked] = useState<string | null>(null);
  const [hackTimer, setHackTimer] = useState(15);
  const currentHackQ = UNIVERSAL_BLUEPRINT_QUESTIONS[hackIdx % UNIVERSAL_BLUEPRINT_QUESTIONS.length];

  useEffect(() => {
    if (activeTab !== 'option-hack' || hackPicked !== null) return;
    if (hackTimer <= 0) return;
    const id = window.setTimeout(() => setHackTimer((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [activeTab, hackPicked, hackTimer]);

  // 3. Skip-Skill Ego-Trap Game
  const [skipIdx, setSkipIdx] = useState(0);
  const [skipChoice, setSkipChoice] = useState<'solve_now' | 'round_2' | 'instant_skip' | null>(null);
  const [skipTimer, setSkipTimer] = useState(15);
  const [skipMatches, setSkipMatches] = useState(0);
  const currentSkipCard = SKIP_SKILL_EGO_TRAPS[skipIdx % SKIP_SKILL_EGO_TRAPS.length];

  useEffect(() => {
    if (activeTab !== 'skip-skill' || skipChoice !== null) return;
    if (skipTimer <= 0) return;
    const id = window.setTimeout(() => setSkipTimer((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [activeTab, skipChoice, skipTimer]);

  // 4. Spot the Error Reverse Mode
  const [errIdx, setErrIdx] = useState(0);
  const [errPickedStep, setErrPickedStep] = useState<number | null>(null);
  const currentErrCard = SPOT_THE_ERROR_CARDS[errIdx % SPOT_THE_ERROR_CARDS.length];

  // 5. Negative-Marking Recovery Challenge (-15 -> +40)
  const [recoveryScore, setRecoveryScore] = useState(-15);
  const [recoveryIdx, setRecoveryIdx] = useState(0);
  const [recoveryFeedback, setRecoveryFeedback] = useState<string | null>(null);
  const recoveryQ = UNIVERSAL_BLUEPRINT_QUESTIONS[recoveryIdx % UNIVERSAL_BLUEPRINT_QUESTIONS.length];

  const handleRecoveryAnswer = (key: string | 'skip') => {
    if (recoveryScore >= 40) return;
    if (key === 'skip') {
      playClick();
      setRecoveryFeedback('Smart Skip (0 marks) — protected your recovery curve from negative marking!');
    } else if (key === recoveryQ.correctKey) {
      playSuccess();
      setRecoveryScore((s) => s + 4);
      setRecoveryFeedback(`+4 Marks! Disciplined accuracy — ${recoveryQ.shortcutTip}`);
    } else {
      playClick();
      setRecoveryScore((s) => s - 1);
      const chosenOpt = recoveryQ.options.find((o) => o.key === key);
      setRecoveryFeedback(
        `−1 Mark (Option-Trap Autopsy): ${chosenOpt?.trapReason ?? 'Calculation/concept slip.'}`
      );
    }
    setRecoveryIdx((i) => (i + 1) % UNIVERSAL_BLUEPRINT_QUESTIONS.length);
  };

  // 6. Reverse-Feynman AI ("Teach PrepsBot to Unlock Diamond Mastery")
  const [feynmanIdx, setFeynmanIdx] = useState(0);
  const [feynmanText, setFeynmanText] = useState('');
  const [feynmanEval, setFeynmanEval] = useState<{
    unlocked: boolean;
    probe: string;
    score: number;
  } | null>(null);
  const [diamondChapters, setDiamondChapters] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('prepskm_diamond_mastery_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const currentFeynmanQ = UNIVERSAL_BLUEPRINT_QUESTIONS[feynmanIdx % UNIVERSAL_BLUEPRINT_QUESTIONS.length];

  const handleEvaluateFeynman = () => {
    const clean = feynmanText.trim();
    if (clean.length < 25) {
      setFeynmanEval({
        unlocked: false,
        probe: 'Too brief! Explain the core physical/mathematical mechanism in at least 2 clear sentences, including what happens at a boundary case.',
        score: 35,
      });
      return;
    }

    const keywords = [
      'because',
      'field',
      'energy',
      'charge',
      'potential',
      'symmetry',
      'limit',
      'ratio',
      'direction',
      'decrease',
      'increase',
      'spontaneous',
      'strand',
      'vertex',
      'inertia',
      'rotation',
      'area',
      'opposite',
      'reduce',
    ];
    const hits = keywords.filter((kw) => clean.toLowerCase().includes(kw)).length;
    const sentenceCount = clean.split(/[.!?]+/).filter((s) => s.trim().length > 8).length;
    const score = Math.min(100, 52 + hits * 11 + (sentenceCount >= 2 ? 15 : 0));
    const unlocked = score >= 75;

    if (unlocked) {
      playSuccess();
      setDiamondChapters((prev) => {
        const next = prev.includes(currentFeynmanQ.chapter) ? prev : [...prev, currentFeynmanQ.chapter];
        try {
          window.localStorage.setItem('prepskm_diamond_mastery_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setFeynmanEval({
        unlocked: true,
        score,
        probe: `Diamond Mastery Unlocked for ${currentFeynmanQ.chapter}! Curious Classmate Follow-Up: ${currentFeynmanQ.shortcutTip}`,
      });
    } else {
      playClick();
      setFeynmanEval({
        unlocked: false,
        score,
        probe: `Good start (${score}/100), but PrepsBot is still curious: what exact cause-and-effect ("because...") drives this formula, and what happens in an extreme boundary case? Add 1 more sentence to unlock Diamond Mastery.`,
      });
    }
  };

  // 7. Syllabus ROI Arbitrage Radar + Desi Mnemonic Vault
  const [upvotedMnemonics, setUpvotedMnemonics] = useState<string[]>([]);
  const personalMistakeCounts = useMemo(() => {
    const entries = extractMistakeEntries(attempts, questions);
    const map = new Map<string, number>();
    for (const e of entries) {
      map.set(e.chapterName.toLowerCase(), (map.get(e.chapterName.toLowerCase()) ?? 0) + 1);
    }
    return map;
  }, [attempts, questions]);

  const rankedRoiChapters = useMemo(() => {
    return SYLLABUS_ROI_BENCHMARKS.map((ch) => {
      const extraErrors = personalMistakeCounts.get(ch.chapter.toLowerCase()) ?? 0;
      const effectiveErrorRate = Math.min(0.95, ch.baselineErrorRate + extraErrors * 0.08);
      const expectedMarksGain = Number((ch.pyqWeightageMarks * effectiveErrorRate).toFixed(1));
      const marksPerHour = Number((expectedMarksGain / ch.avgMasteryHours).toFixed(1));
      return {
        ...ch,
        effectiveErrorRate: Math.round(effectiveErrorRate * 100),
        expectedMarksGain,
        marksPerHour,
      };
    }).sort((a, b) => b.marksPerHour - a.marksPerHour);
  }, [personalMistakeCounts]);

  return (
    <PageLayout>
      <SeoHead
        title="Scientific Tukka Mode & Exam-Hall Street-Smart Lab | Prepskm"
        description="Train 50-50 option elimination, Dimensional Analysis option-hacking, Skip-Skill Ego-Traps, Spot-the-Error, Reverse-Feynman Diamond Mastery, and Marks-Per-Hour Syllabus ROI."
        canonicalPath="/tukka-lab"
      />

      <ResponsiveContainer className="py-8 sm:py-10 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF7A00]">
              Category-First Exam-Science &amp; Risk Management Suite
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              Scientific &ldquo;Tukka Mode&rdquo; &amp; Exam-IQ Lab
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
              Competitive exams (JEE Main, JEE Advanced, NEET UG, and Boards) are risk-management games. Master 50-50 elimination, Option-Trap Autopsy, Skip-Skill, Reverse-Feynman mastery, and Marks-Per-Hour arbitrage.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B1120] border border-cyan-500/30 text-xs font-semibold text-cyan-300 shrink-0 tabular-nums">
            <Award className="w-4 h-4 text-[#FF7A00]" />
            <span>{diamondChapters.length} Diamond Mastery Chapter{diamondChapters.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-800">
          {LAB_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClick();
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#0B1120] border-slate-800 text-slate-300 hover:border-cyan-500/40 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-white/15 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* ============================================================
            TAB 1: 50-50 ELIMINATION TRAINER + OPTION-TRAP AUTOPSY
           ============================================================ */}
        {activeTab === 'elim-5050' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
                  {currentElimQ.subject} · {currentElimQ.chapter} · {formatTukkaTracks(currentElimQ.examTracks)}
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  Cross out 2 IMPOSSIBLE options in 20 seconds (Do NOT solve fully!)
                </h2>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-bold">
                  Survival Rate: {elimScore.hits}/{elimScore.total}
                </span>
                <span
                  data-testid="tukka-elim-timer"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold ${
                    elimStarted && elimTimer <= 6
                      ? 'bg-rose-950/60 border-rose-500/60 text-rose-300'
                      : 'bg-slate-900 border-cyan-500/40 text-[#00D4FF]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {elimTimer}s
                </span>
              </div>
            </div>

            {!elimStarted ? (
              <div
                data-testid="tukka-elim-intro"
                className="p-6 sm:p-8 rounded-2xl bg-[#060A14] border border-cyan-500/25 text-center space-y-4"
              >
                <p className="text-sm sm:text-base text-slate-200 max-w-xl mx-auto leading-relaxed">
                  You will get <strong className="text-white">20 seconds per question</strong> to cross out 2 impossible options using units, dimensions, and extreme limits — without solving the full algebra.
                </p>
                <button
                  type="button"
                  data-testid="tukka-start-drill-btn"
                  onClick={() => {
                    playSuccess();
                    setElimTimer(20);
                    setCrossedKeys([]);
                    setElimSubmitted(false);
                    setElimStarted(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-[#060A14] text-sm font-extrabold shadow-lg transition-colors cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>Start 20s Speed Drill</span>
                </button>
              </div>
            ) : (
              <>
            <div className="p-4 rounded-xl bg-[#060A14] border border-slate-800 text-sm sm:text-base text-slate-100 leading-relaxed">
              {currentElimQ.stemLatex}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentElimQ.options.map((opt) => {
                const isCrossed = crossedKeys.includes(opt.key);
                const isCorrect = opt.key === currentElimQ.correctKey;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={elimSubmitted}
                    onClick={() => toggleCrossOption(opt.key)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      elimSubmitted
                        ? isCorrect
                          ? 'bg-emerald-950/40 border-emerald-500/70 text-emerald-100'
                          : isCrossed
                            ? 'bg-slate-900/70 border-cyan-500/50 text-slate-300'
                            : 'bg-slate-900/50 border-slate-800 text-slate-400'
                        : isCrossed
                          ? 'bg-rose-950/40 border-rose-500/60 text-rose-200 line-through'
                          : 'bg-[#060A14]/90 border-slate-800 text-slate-100 hover:border-[#00D4FF]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#00D4FF]">
                        Option {opt.key}
                      </span>
                      {isCrossed && !elimSubmitted && (
                        <span className="text-[11px] font-bold text-rose-400">Crossed Out</span>
                      )}
                      {elimSubmitted && isCorrect && (
                        <span className="text-[11px] font-bold text-emerald-400">Correct Answer</span>
                      )}
                    </div>
                    <p className="mt-1.5 font-mono text-sm font-semibold">{opt.latex}</p>
                    {elimSubmitted && (opt.elimHint || opt.trapReason) && (
                      <p className="mt-2 text-xs text-amber-300/90 leading-snug">
                        <strong>Option-Trap Autopsy:</strong> {opt.elimHint || opt.trapReason}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {elimSubmitted && (
              <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-500/40 text-xs sm:text-sm text-blue-100 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-[#00D4FF] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">
                    {!crossedKeys.includes(currentElimQ.correctKey) && crossedKeys.length === 2
                      ? 'Clean 50-50 Elimination! You kept the true answer alive.'
                      : 'Careful — you eliminated the true answer or timed out! Review the trap autopsy above.'}
                  </p>
                  <p className="mt-1 text-slate-300">{currentElimQ.shortcutTip}</p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-400">
                Selected to eliminate: <strong className="text-white">{crossedKeys.length} / 2</strong>
              </p>
              {!elimSubmitted ? (
                <button
                  type="button"
                  disabled={crossedKeys.length !== 2}
                  onClick={handleLockElimination}
                  className="px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] disabled:opacity-45 text-[#060A14] text-xs font-bold transition-colors cursor-pointer"
                >
                  Lock 50-50 Elimination
                </button>
              ) : (
                <button
                  type="button"
                  onClick={nextElimQuestion}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Next Elimination Drill →
                </button>
              )}
            </div>
              </>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: "SOLVE WITHOUT SOLVING" LAB (OPTION-HACKING)
           ============================================================ */}
        {activeTab === 'option-hack' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#FF9E3D]">
                  Hack Strategy: {currentHackQ.hackStrategy ?? 'Dimensional & Limit Check'}
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  Solve in 15 seconds WITHOUT writing full algebra
                </h2>
              </div>
              <span className="font-mono text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-[#00D4FF] tabular-nums">
                {hackTimer}s left
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[#060A14] border border-slate-800 text-sm sm:text-base text-slate-100 leading-relaxed">
              {currentHackQ.stemLatex}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentHackQ.options.map((opt) => {
                const picked = hackPicked === opt.key;
                const isRight = opt.key === currentHackQ.correctKey;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={hackPicked !== null}
                    onClick={() => {
                      setHackPicked(opt.key);
                      if (isRight) playSuccess();
                      else playClick();
                    }}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      hackPicked === null
                        ? 'bg-[#060A14] border-slate-800 text-white hover:border-[#00D4FF]/60'
                        : isRight
                          ? 'bg-emerald-950/50 border-emerald-500 text-emerald-100'
                          : picked
                            ? 'bg-rose-950/50 border-rose-500 text-rose-100'
                            : 'bg-slate-900/50 border-slate-800 text-slate-400'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold text-[#00D4FF]">Option {opt.key}</span>
                    <p className="mt-1 font-mono text-sm font-bold">{opt.latex}</p>
                    {hackPicked && opt.trapReason && (
                      <p className="mt-1.5 text-xs text-amber-300">Trap: {opt.trapReason}</p>
                    )}
                  </button>
                );
              })}
            </div>

            {hackPicked && (
              <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-600/50 text-xs sm:text-sm text-emerald-100 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#FF7A00]" />
                  15-Second Option-Hacking Shortcut:
                </p>
                <p className="text-slate-200 leading-relaxed">{currentHackQ.shortcutTip}</p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setHackIdx((i) => (i + 1) % UNIVERSAL_BLUEPRINT_QUESTIONS.length);
                  setHackPicked(null);
                  setHackTimer(15);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                Next Option-Hack Problem →
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: "SKIP-SKILL" EGO-TRAP GAME
           ============================================================ */}
        {activeTab === 'skip-skill' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#FF7A00]">
                  {currentSkipCard.subject} · {currentSkipCard.examTag}
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  15-Second Rapid Triage: Solve Now, Round 2, or Instant Skip?
                </h2>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-bold">
                  Topper Matches: {skipMatches}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-[#00D4FF] font-bold">
                  {skipTimer}s
                </span>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-[#060A14] border border-slate-800 text-base text-slate-100 leading-relaxed">
              {currentSkipCard.prompt}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { id: 'solve_now', label: 'Solve Now (Round 1 <45s)', tone: 'border-emerald-500/50 hover:bg-emerald-950/40 text-emerald-300' },
                  { id: 'round_2', label: 'Mark for Round 2 (1–2m)', tone: 'border-cyan-500/50 hover:bg-cyan-950/40 text-cyan-300' },
                  { id: 'instant_skip', label: 'Instant Skip (Ego Trap!)', tone: 'border-rose-500/50 hover:bg-rose-950/40 text-rose-300' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  disabled={skipChoice !== null}
                  onClick={() => {
                    setSkipChoice(btn.id);
                    if (btn.id === currentSkipCard.recommendedAction) {
                      playSuccess();
                      setSkipMatches((m) => m + 1);
                    } else {
                      playClick();
                    }
                  }}
                  className={`p-4 rounded-xl border bg-[#060A14] text-sm font-bold transition-all cursor-pointer ${btn.tone} ${
                    skipChoice === btn.id ? 'ring-2 ring-white/50' : ''
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {skipChoice && (
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-700 space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-bold ${
                      skipChoice === currentSkipCard.recommendedAction
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {skipChoice === currentSkipCard.recommendedAction
                      ? 'Exact Topper Decision!'
                      : `Topper Decision: ${currentSkipCard.recommendedAction.replace('_', ' ').toUpperCase()}`}
                  </span>
                  <span className="font-mono text-slate-400">
                    Avg student time: {currentSkipCard.avgTimeTrapSec}s
                  </span>
                </div>
                <p className="text-slate-200">{currentSkipCard.topperReason}</p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setSkipIdx((i) => (i + 1) % SKIP_SKILL_EGO_TRAPS.length);
                  setSkipChoice(null);
                  setSkipTimer(15);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                Next Triage Card →
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 4: "SPOT THE ERROR" REVERSE MODE
           ============================================================ */}
        {activeTab === 'spot-error' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-400">
                {currentErrCard.subject} · Fastest Cure for Silly Mistakes
              </p>
              <h2 className="font-display text-lg font-bold text-white mt-0.5">
                {currentErrCard.title} — Click the ONE flawed step below
              </h2>
              <p className="mt-2 p-3.5 rounded-xl bg-[#060A14] border border-slate-800 text-sm text-slate-200">
                {currentErrCard.question}
              </p>
            </div>

            <div className="space-y-2.5">
              {currentErrCard.steps.map((step, idx) => {
                const isFlaw = idx === currentErrCard.flawedStepIndex;
                const picked = errPickedStep === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={errPickedStep !== null}
                    onClick={() => {
                      setErrPickedStep(idx);
                      if (isFlaw) playSuccess();
                      else playClick();
                    }}
                    className={`w-full text-left p-4 rounded-xl border font-mono text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      errPickedStep === null
                        ? 'bg-[#060A14] border-slate-800 text-slate-100 hover:border-[#FF7A00]/60'
                        : isFlaw
                          ? 'bg-emerald-950/50 border-emerald-500 text-emerald-100'
                          : picked
                            ? 'bg-rose-950/50 border-rose-500 text-rose-100'
                            : 'bg-slate-900/50 border-slate-800 text-slate-400'
                    }`}
                  >
                    <span>{step}</span>
                    {errPickedStep !== null && isFlaw && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    {errPickedStep !== null && picked && !isFlaw && (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {errPickedStep !== null && (
              <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-600/50 text-xs sm:text-sm text-amber-100">
                <p className="font-bold">
                  {errPickedStep === currentErrCard.flawedStepIndex
                    ? 'Eagle Eye! You caught the hidden slip!'
                    : `Flawed line was Step ${currentErrCard.flawedStepIndex + 1}.`}
                </p>
                <p className="mt-1 text-slate-200">{currentErrCard.fixExplanation}</p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setErrIdx((i) => (i + 1) % SPOT_THE_ERROR_CARDS.length);
                  setErrPickedStep(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                Next Worked Solution →
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 5: NEGATIVE-MARKING RECOVERY CHALLENGE (-15 -> +40)
           ============================================================ */}
        {activeTab === 'recovery' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#FF7A00]">
                  High-Stakes Discipline Drill (+4 Correct · −1 Wrong · 0 Smart Skip)
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  Start at −15 Marks and Climb to +40 With Zero Blind Guesses
                </h2>
              </div>
              <div className="flex items-center gap-2.5">
                <span
                  className={`font-mono text-xl font-extrabold px-4 py-1.5 rounded-xl border tabular-nums ${
                    recoveryScore >= 40
                      ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300'
                      : recoveryScore < 0
                        ? 'bg-rose-950/60 border-rose-500/60 text-rose-300'
                        : 'bg-blue-950/60 border-cyan-500/50 text-[#00D4FF]'
                  }`}
                >
                  {recoveryScore > 0 ? `+${recoveryScore}` : recoveryScore} / +40
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setRecoveryScore(-15);
                    setRecoveryFeedback(null);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  aria-label="Reset recovery challenge"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Recovery Progress Bar */}
            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FF7A00] via-[#00D4FF] to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(4, ((recoveryScore + 20) / 60) * 100))}%` }}
              />
            </div>

            {recoveryScore >= 40 ? (
              <div className="p-6 rounded-2xl bg-emerald-950/50 border border-emerald-500/60 text-center space-y-3">
                <Flame className="w-10 h-10 text-[#FF7A00] mx-auto" />
                <h3 className="font-display text-2xl font-bold text-white">
                  Challenge Conquered! Climbed from −15 to +{recoveryScore}
                </h3>
                <p className="text-sm text-emerald-200">
                  Zero blind guesses, pure negative-marking control. Carry this exact discipline into your next CBT mock!
                </p>
              </div>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-[#060A14] border border-slate-800 text-sm sm:text-base text-slate-100 leading-relaxed">
                  {recoveryQ.stemLatex}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {recoveryQ.options.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleRecoveryAnswer(opt.key)}
                      className="text-left p-4 rounded-xl bg-[#060A14] border border-slate-800 hover:border-[#00D4FF]/60 text-white transition-all cursor-pointer"
                    >
                      <span className="font-mono text-xs font-bold text-[#00D4FF]">Option {opt.key}</span>
                      <p className="mt-1 font-mono text-sm font-semibold">{opt.latex}</p>
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleRecoveryAnswer('skip')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    Smart Skip (0 Marks)
                  </button>
                  {recoveryFeedback && (
                    <p className="text-xs text-cyan-200 font-medium">{recoveryFeedback}</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 6: REVERSE-FEYNMAN AI ("TEACH PREPSBOT TO UNLOCK MASTERY")
           ============================================================ */}
        {activeTab === 'feynman' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
                  Reverse-Feynman AI · Teach PrepsBot to Unlock Diamond Mastery
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  {currentFeynmanQ.subject}: {currentFeynmanQ.chapter}
                </h2>
              </div>
              {diamondChapters.includes(currentFeynmanQ.chapter) && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/50 text-xs font-bold text-cyan-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Diamond Mastery Unlocked
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#060A14] border border-cyan-500/30 flex items-start gap-3">
              <Brain className="w-5 h-5 text-[#00D4FF] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FF9E3D]">
                  Curious Classmate PrepsBot asks:
                </p>
                <p className="text-sm sm:text-base font-semibold text-white">
                  &ldquo;{currentFeynmanQ.feynmanPrompt}&rdquo;
                </p>
              </div>
            </div>

            <textarea
              rows={4}
              value={feynmanText}
              onChange={(e) => setFeynmanText(e.target.value)}
              placeholder="Explain it clearly in 2 sentences as if teaching a friend (include the cause 'because...' and a boundary check)..."
              className="w-full rounded-xl bg-[#060A14] border border-slate-700 p-4 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
            />

            {feynmanEval && (
              <div
                className={`p-4 rounded-xl border text-xs sm:text-sm space-y-1 ${
                  feynmanEval.unlocked
                    ? 'bg-emerald-950/50 border-emerald-500/60 text-emerald-100'
                    : 'bg-amber-950/40 border-amber-500/50 text-amber-100'
                }`}
              >
                <p className="font-bold">
                  Clarity Score: {feynmanEval.score}/100
                </p>
                <p className="leading-relaxed">{feynmanEval.probe}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setFeynmanIdx((i) => (i + 1) % UNIVERSAL_BLUEPRINT_QUESTIONS.length);
                  setFeynmanText('');
                  setFeynmanEval(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Switch Concept Prompt
              </button>
              <button
                type="button"
                onClick={handleEvaluateFeynman}
                className="px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-[#060A14] text-xs font-bold cursor-pointer"
              >
                Teach PrepsBot &amp; Check Mastery
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 7: SYLLABUS ROI "MARKS-PER-HOUR" RADAR + DESI MNEMONIC VAULT
           ============================================================ */}
        {activeTab === 'roi-mnemonics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Marks-Per-Hour Arbitrage Radar */}
            <div className="lg:col-span-7 rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <TrendingUp className="w-5 h-5 text-[#00D4FF]" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Syllabus ROI &ldquo;Marks-Per-Hour&rdquo; Arbitrage Radar
                  </h2>
                  <p className="text-xs text-slate-400">
                    Ranked by (PYQ Weightage × Personal Error Rate) ÷ Avg Mastery Hours
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {rankedRoiChapters.map((ch, i) => (
                  <div
                    key={ch.id}
                    className="p-3.5 rounded-xl bg-[#060A14]/85 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#FF7A00]">#{i + 1}</span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          {ch.subject} · {formatTukkaTracks(ch.examTracks)}
                        </span>
                      </div>
                      <p className="font-display text-sm font-bold text-white truncate mt-0.5">
                        {ch.chapter}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {ch.avgMasteryHours} hrs study → +{ch.expectedMarksGain} expected marks ({ch.effectiveErrorRate}% error exposure)
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="text-base font-extrabold text-emerald-400">
                        +{ch.marksPerHour} m/hr
                      </p>
                      <p className="text-[10px] text-slate-400">{ch.pyqWeightageMarks}m weightage</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Desi Mnemonic & Memory-Hook Vault */}
            <div className="lg:col-span-5 rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <Compass className="w-5 h-5 text-[#FF7A00]" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Desi Mnemonic &amp; Memory-Hook Vault
                  </h2>
                  <p className="text-xs text-slate-400">
                    1-line Hinglish &amp; English hooks ranked by student upvotes
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {DESI_MNEMONIC_VAULT.map((item) => {
                  const upvoted = upvotedMnemonics.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#060A14]/85 border border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#00D4FF]">
                          {item.subject} · {item.language}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playClick();
                            setUpvotedMnemonics((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((x) => x !== item.id)
                                : [...prev, item.id]
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer tabular-nums ${
                            upvoted
                              ? 'bg-[#FF7A00]/20 text-[#FF9E3D] border border-[#FF7A00]/50'
                              : 'bg-slate-800 text-slate-300 hover:text-white'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                          {item.upvotes + (upvoted ? 1 : 0)}
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-slate-300">{item.topic}</p>
                      <p className="font-display text-sm font-bold text-white">{item.mnemonic}</p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{item.decoding}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </ResponsiveContainer>
    </PageLayout>
  );
}
