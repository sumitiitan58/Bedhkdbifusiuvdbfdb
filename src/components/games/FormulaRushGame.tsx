import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Zap } from 'lucide-react';
import { RichMathText } from '../math/KatexFormula';
import {
  detectGameDeviceProfile,
  recordStudyGameCompletion,
  type GameExamTrack,
  type GameMissedItem,
} from './gameEngine';
import { GameRoundSummary } from './GameRoundSummary';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface FormulaPrompt {
  id: string;
  tracks: GameExamTrack[];
  chapter: string;
  question: string;
  options: string[];
  correctIdx: number;
}

const FORMULA_BANK: FormulaPrompt[] = [
  {
    id: 'fr-1',
    tracks: ['JEE', 'NEET', 'CBSE', 'BSEB'],
    chapter: 'Electrostatics',
    question: 'Electric field due to an infinite line charge of linear density $\\lambda$ at distance $r$:',
    options: [
      '$E = \\frac{\\lambda}{2\\pi\\varepsilon_0 r}$',
      '$E = \\frac{\\lambda}{4\\pi\\varepsilon_0 r^2}$',
      '$E = \\frac{\\lambda}{\\varepsilon_0 r}$',
      '$E = \\frac{2\\lambda}{\\pi\\varepsilon_0 r}$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-2',
    tracks: ['JEE', 'NEET', 'CBSE', 'BSEB'],
    chapter: 'Ray Optics',
    question: 'Lens Maker’s Formula for a thin lens of refractive index $n$ in air:',
    options: [
      '$\\frac{1}{f} = (n-1)\\left(\\frac{1}{R_1} - \\frac{1}{R_2}\\right)$',
      '$\\frac{1}{f} = (n+1)\\left(\\frac{1}{R_1} + \\frac{1}{R_2}\\right)$',
      '$\\frac{1}{f} = n\\left(\\frac{1}{R_1} - \\frac{1}{R_2}\\right)$',
      '$f = (n-1)(R_1 - R_2)$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-3',
    tracks: ['JEE', 'CBSE', 'BSEB'],
    chapter: 'Alternating Current',
    question: 'Resonant angular frequency $\\omega_0$ of a series LCR circuit:',
    options: [
      '$\\omega_0 = \\frac{1}{\\sqrt{LC}}$',
      '$\\omega_0 = \\sqrt{LC}$',
      '$\\omega_0 = \\frac{1}{LC}$',
      '$\\omega_0 = \\frac{R}{\\sqrt{LC}}$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-4',
    tracks: ['JEE', 'NEET', 'CBSE', 'BSEB'],
    chapter: 'Modern Physics',
    question: 'de Broglie wavelength $\\lambda$ of an electron accelerated through potential $V$ volts:',
    options: [
      '$\\lambda \\approx \\frac{12.27}{\\sqrt{V}}\\text{ \\AA}$',
      '$\\lambda \\approx \\frac{12.27}{V}\\text{ \\AA}$',
      '$\\lambda \\approx 12.27\\sqrt{V}\\text{ \\AA}$',
      '$\\lambda \\approx \\frac{6.63}{\\sqrt{V}}\\text{ \\AA}$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-5',
    tracks: ['JEE', 'NEET', 'CBSE', 'BSEB'],
    chapter: 'Chemical Kinetics',
    question: 'Half-life $t_{1/2}$ of a First-Order chemical reaction with rate constant $k$:',
    options: [
      '$t_{1/2} = \\frac{0.693}{k}$',
      '$t_{1/2} = \\frac{[A]_0}{2k}$',
      '$t_{1/2} = \\frac{1}{k[A]_0}$',
      '$t_{1/2} = 0.693 k$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-6',
    tracks: ['JEE', 'CBSE', 'BSEB'],
    chapter: 'Rotational Motion',
    question: 'Moment of inertia of a solid sphere of mass $M$ and radius $R$ about its diameter:',
    options: [
      '$I = \\frac{2}{5}MR^2$',
      '$I = \\frac{2}{3}MR^2$',
      '$I = \\frac{1}{2}MR^2$',
      '$I = \\frac{7}{5}MR^2$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-7',
    tracks: ['NEET', 'JEE', 'CBSE', 'BSEB'],
    chapter: 'Thermodynamics',
    question: 'Work done in an isothermal reversible expansion of $n$ moles of ideal gas from $V_1$ to $V_2$:',
    options: [
      '$W = 2.303 nRT \\log_{10}\\left(\\frac{V_2}{V_1}\\right)$',
      '$W = \\frac{nR\\Delta T}{\\gamma - 1}$',
      '$W = P(V_2 + V_1)$',
      '$W = nC_v \\Delta T$',
    ],
    correctIdx: 0,
  },
  {
    id: 'fr-8',
    tracks: ['JEE', 'NEET', 'CBSE', 'BSEB'],
    chapter: 'Magnetism',
    question: 'Magnetic field at the center of a circular loop of radius $R$ carrying current $I$:',
    options: [
      '$B = \\frac{\\mu_0 I}{2R}$',
      '$B = \\frac{\\mu_0 I}{2\\pi R}$',
      '$B = \\frac{\\mu_0 I}{4R}$',
      '$B = \\frac{\\mu_0 I}{R^2}$',
    ],
    correctIdx: 0,
  },
];

interface Props {
  track: GameExamTrack;
  liteMode: boolean;
  uid: string;
  username: string;
  displayName: string;
  onXpRecorded: (xp: number, warmup: boolean) => void;
}

export default function FormulaRushGame({
  track,
  liteMode,
  uid,
  username,
  displayName,
  onXpRecorded,
}: Props) {
  const deck = useMemo(() => {
    const filtered =
      track === 'All' ? FORMULA_BANK : FORMULA_BANK.filter((q) => q.tracks.includes(track));
    return (filtered.length >= 6 ? filtered : FORMULA_BANK).slice(0, 8);
  }, [track]);

  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [finished, setFinished] = useState(false);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [missedItems, setMissedItems] = useState<GameMissedItem[]>([]);
  const [xpSummary, setXpSummary] = useState<{ xp: number; warmup: boolean; reason?: string } | null>(null);
  const startedAtRef = useRef(Date.now());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 60fps combo particle ribbon canvas (automatically skipped in Lite Mode)
  useEffect(() => {
    if (liteMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { dpr } = detectGameDeviceProfile();
    const w = 480;
    const h = 44;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);

    let raf = 0;
    let phase = 0;
    const render = () => {
      phase += 0.06 + streak * 0.015;
      ctx.clearRect(0, 0, w, h);
      const ratio = Math.max(0, timeLeft / 60);
      ctx.fillStyle = 'rgba(29, 78, 216, 0.14)';
      ctx.fillRect(0, 14, w, 14);
      const grad = ctx.createLinearGradient(0, 0, w * ratio, 0);
      grad.addColorStop(0, '#1D4ED8');
      grad.addColorStop(1, streak >= 3 ? '#059669' : '#22D3EE');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 14, w * ratio, 14);

      for (let i = 0; i < Math.min(10, streak * 2 + 2); i += 1) {
        const x = ((i * 53 + phase * 24) % Math.max(20, w * ratio));
        const y = 21 + Math.sin(phase + i) * 9;
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fill();
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [liteMode, streak, timeLeft]);

  useEffect(() => {
    if (finished) return;
    if (timeLeft <= 0) {
      setFinished(true);
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [timeLeft, finished]);

  useEffect(() => {
    if (!finished) return;
    const elapsed = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000));
    void recordStudyGameCompletion({
      uid,
      username,
      displayName,
      track,
      gameId: 'formula-rush',
      correctCount: score,
      totalQuestions: deck.length,
      elapsedSeconds: elapsed,
    }).then((res) => {
      setXpSummary({ xp: res.xpAwarded, warmup: res.warmupMode, reason: res.reason });
      onXpRecorded(res.xpAwarded, res.warmupMode);
    });
  }, [finished, score, deck.length, uid, username, displayName, track, onXpRecorded]);

  const current = deck[idx];

  const handleChoose = (optIdx: number) => {
    if (finished || feedback) return;
    const ok = optIdx === current.correctIdx;
    if (ok) {
      setScore((s) => s + 1);
      setStreak((s) => s + 1);
      setFeedback('correct');
      playSuccess();
    } else {
      setStreak(0);
      setFeedback('wrong');
      setMissedItems((prev) => [
        ...prev,
        {
          id: `${current.id}-${Date.now()}`,
          subject: 'Physics & Chemistry',
          chapter: current.chapter,
          question: current.question,
          yourAnswer: current.options[optIdx] ?? 'Skipped',
          correctAnswer: current.options[current.correctIdx],
        },
      ]);
      playClick();
    }
    window.setTimeout(() => {
      setFeedback(null);
      if (idx + 1 >= deck.length) {
        setFinished(true);
      } else {
        setIdx((v) => v + 1);
      }
    }, 520);
  };

  const reset = () => {
    startedAtRef.current = Date.now();
    setIdx(0);
    setScore(0);
    setStreak(0);
    setTimeLeft(60);
    setFinished(false);
    setFeedback(null);
    setMissedItems([]);
    setXpSummary(null);
  };

  if (finished) {
    return (
      <GameRoundSummary
        gameTitle="Formula Rush"
        track={track}
        score={score}
        total={deck.length}
        uid={uid}
        xpSummary={xpSummary}
        missedItems={missedItems}
        onReplay={reset}
      />
    );
  }

  return (
    <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="px-2.5 py-1 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#22D3EE] font-mono text-xs font-bold">
          {current.chapter} · Q{idx + 1}/{deck.length}
        </span>
        <div className="flex items-center gap-3 font-mono text-xs font-bold">
          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <Flame className="w-3.5 h-3.5" /> {streak}x Combo
          </span>
          <span className="inline-flex items-center gap-1 text-[#059669] dark:text-emerald-400">
            <Zap className="w-3.5 h-3.5" /> {timeLeft}s
          </span>
        </div>
      </div>

      {liteMode ? (
        <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-[#1D4ED8] transition-all duration-300"
            style={{ width: `${Math.round((timeLeft / 60) * 100)}%` }}
          />
        </div>
      ) : (
        <canvas ref={canvasRef} className="w-full h-11 rounded-xl" />
      )}

      <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 text-sm sm:text-base font-semibold text-[#0F172A] dark:text-white">
        <RichMathText text={current.question} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {current.options.map((opt, optIdx) => {
          const isCorrect = optIdx === current.correctIdx;
          const highlight =
            feedback === 'correct' && isCorrect
              ? 'border-emerald-500 bg-emerald-500/12'
              : feedback === 'wrong' && isCorrect
                ? 'border-emerald-500 bg-emerald-500/12'
                : 'border-[#CBD5E1] dark:border-slate-700 hover:border-[#1D4ED8] bg-white dark:bg-slate-950';
          return (
            <button
              key={optIdx}
              type="button"
              onClick={() => handleChoose(optIdx)}
              className={`min-h-[56px] p-3.5 rounded-xl border text-left text-sm text-[#0F172A] dark:text-white transition cursor-pointer ${highlight}`}
            >
              <RichMathText text={opt} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
