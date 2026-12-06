import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator } from 'lucide-react';
import { RichMathText } from '../math/KatexFormula';
import { recordStudyGameCompletion, type GameExamTrack, type GameMissedItem } from './gameEngine';
import { GameRoundSummary } from './GameRoundSummary';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface SprintCalcItem {
  prompt: string;
  options: string[];
  correctIdx: number;
  tag: string;
}

const CALC_BANK: SprintCalcItem[] = [
  {
    tag: 'Dimensional Analysis',
    prompt: 'SI unit & dimensions of Planck’s Constant $h$ (E = hν):',
    options: ['J·s  [M L² T⁻¹]', 'J/s  [M L² T⁻³]', 'N·m  [M L² T⁻²]', 'kg·m/s  [M L T⁻¹]'],
    correctIdx: 0,
  },
  {
    tag: 'Log Shortcut (pH)',
    prompt: 'If $[H^+] = 2 \\times 10^{-4}\\text{ M}$ (given $\\log_{10} 2 = 0.301$), pH equals:',
    options: ['3.70', '4.30', '2.70', '3.30'],
    correctIdx: 0,
  },
  {
    tag: 'Unit Conversion',
    prompt: 'Convert speed 72 km/h directly into m/s:',
    options: ['20 m/s', '18 m/s', '25 m/s', '15 m/s'],
    correctIdx: 0,
  },
  {
    tag: 'Physics Fast Calc',
    prompt: 'Two resistors 6 Ω and 3 Ω in parallel give equivalent resistance:',
    options: ['2 Ω', '4.5 Ω', '9 Ω', '1.5 Ω'],
    correctIdx: 0,
  },
  {
    tag: 'Molarity Sprint',
    prompt: '4 g of NaOH (molar mass 40 g/mol) dissolved in 500 mL water has Molarity:',
    options: ['0.2 M', '0.1 M', '0.5 M', '2.0 M'],
    correctIdx: 0,
  },
  {
    tag: 'Electrostatics Constant',
    prompt: 'Value of $\\frac{1}{4\\pi\\varepsilon_0}$ in SI units:',
    options: ['9 × 10⁹ N·m²/C²', '8.85 × 10⁻¹² N·m²/C²', '6.63 × 10⁻³⁴ N·m²/C²', '9 × 10⁻⁹ N·m²/C²'],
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

export default function MentalCalcUnitSprintGame({
  track,
  uid,
  username,
  displayName,
  onXpRecorded,
}: Props) {
  const deck = useMemo(() => CALC_BANK, []);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(45);
  const [picked, setPicked] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [missedItems, setMissedItems] = useState<GameMissedItem[]>([]);
  const [xpSummary, setXpSummary] = useState<{ xp: number; warmup: boolean; reason?: string } | null>(null);
  const startedAtRef = useRef(Date.now());

  useEffect(() => {
    if (finished) return;
    if (timeLeft <= 0) {
      setFinished(true);
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [timeLeft, finished]);

  useEffect(() => {
    if (!finished) return;
    const elapsed = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000));
    void recordStudyGameCompletion({
      uid,
      username,
      displayName,
      track,
      gameId: 'mental-calc-unit',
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
    if (picked !== null || finished) return;
    setPicked(optIdx);
    if (optIdx === current.correctIdx) {
      setScore((s) => s + 1);
      playSuccess();
    } else {
      setMissedItems((prev) => [
        ...prev,
        {
          id: `calc-${idx}-${Date.now()}`,
          subject: 'Mental Calc & Units',
          chapter: current.tag,
          question: current.prompt,
          yourAnswer: current.options[optIdx] ?? 'Skipped',
          correctAnswer: current.options[current.correctIdx],
        },
      ]);
      playClick();
    }
    window.setTimeout(() => {
      setPicked(null);
      if (idx + 1 >= deck.length) {
        setFinished(true);
      } else {
        setIdx((v) => v + 1);
      }
    }, 450);
  };

  const reset = () => {
    startedAtRef.current = Date.now();
    setIdx(0);
    setScore(0);
    setTimeLeft(45);
    setPicked(null);
    setMissedItems([]);
    setFinished(false);
    setXpSummary(null);
  };

  if (finished) {
    return (
      <GameRoundSummary
        gameTitle="Mental Calc & Unit Sprint"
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
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-1 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#22D3EE] font-mono text-xs font-bold inline-flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5" /> {current.tag} · {idx + 1}/{deck.length}
        </span>
        <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
          {timeLeft}s left · {score}/{deck.length}
        </span>
      </div>

      <div className="text-sm sm:text-base font-semibold text-[#0F172A] dark:text-white bg-[#F8FAFC] dark:bg-slate-950 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800">
        <RichMathText text={current.prompt} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {current.options.map((opt, optIdx) => {
          const isRight = optIdx === current.correctIdx;
          const style =
            picked !== null && isRight
              ? 'border-emerald-500 bg-emerald-500/12'
              : picked === optIdx && !isRight
                ? 'border-rose-500 bg-rose-500/12'
                : 'border-[#CBD5E1] dark:border-slate-700 hover:border-[#1D4ED8] bg-white dark:bg-slate-950';
          return (
            <button
              key={optIdx}
              type="button"
              onClick={() => handleChoose(optIdx)}
              className={`min-h-[52px] p-3.5 rounded-xl border text-left text-sm font-mono font-semibold text-[#0F172A] dark:text-white transition cursor-pointer ${style}`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}
