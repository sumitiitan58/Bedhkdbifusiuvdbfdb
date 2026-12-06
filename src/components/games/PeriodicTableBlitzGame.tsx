import { useEffect, useMemo, useRef, useState } from 'react';
import { Atom } from 'lucide-react';
import { recordStudyGameCompletion, type GameExamTrack, type GameMissedItem } from './gameEngine';
import { GameRoundSummary } from './GameRoundSummary';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface ElementChallenge {
  symbol: string;
  name: string;
  atomicNo: number;
  block: 's-block' | 'p-block' | 'd-block' | 'f-block';
  prompt: string;
  options: string[];
  correctIdx: number;
}

const PERIODIC_BANK: ElementChallenge[] = [
  {
    symbol: 'Cr',
    name: 'Chromium',
    atomicNo: 24,
    block: 'd-block',
    prompt: 'Ground-state valence electronic configuration of Chromium (Z = 24):',
    options: ['[Ar] 3d⁵ 4s¹', '[Ar] 3d⁴ 4s²', '[Ar] 3d⁶ 4s⁰', '[Ar] 3d³ 4s²'],
    correctIdx: 0,
  },
  {
    symbol: 'F',
    name: 'Fluorine',
    atomicNo: 9,
    block: 'p-block',
    prompt: 'Which halogen has the highest negative electron gain enthalpy (most exothermic)?',
    options: ['Chlorine (Cl)', 'Fluorine (F)', 'Bromine (Br)', 'Iodine (I)'],
    correctIdx: 0,
  },
  {
    symbol: 'Cu',
    name: 'Copper',
    atomicNo: 29,
    block: 'd-block',
    prompt: 'Ground-state configuration of Copper (Z = 29) due to completely filled d-subshell stability:',
    options: ['[Ar] 3d¹⁰ 4s¹', '[Ar] 3d⁹ 4s²', '[Ar] 3d¹⁰ 4s²', '[Ar] 3d⁸ 4s²'],
    correctIdx: 0,
  },
  {
    symbol: 'B',
    name: 'Boron',
    atomicNo: 5,
    block: 'p-block',
    prompt: 'Diagonal relationship in Group 13: Boron (B) shows strongest chemical similarity to:',
    options: ['Silicon (Si)', 'Magnesium (Mg)', 'Carbon (C)', 'Aluminium (Al)'],
    correctIdx: 0,
  },
  {
    symbol: 'Gd',
    name: 'Gadolinium',
    atomicNo: 64,
    block: 'f-block',
    prompt: 'Why does Gadolinium (Z = 64) have an unexpectedly low 3rd ionization enthalpy?',
    options: [
      'Stable half-filled 4f⁷ configuration',
      'Full 5d¹⁰ orbital',
      'Zero lanthanoid contraction',
      'Alkali metal behavior',
    ],
    correctIdx: 0,
  },
  {
    symbol: 'N',
    name: 'Nitrogen',
    atomicNo: 7,
    block: 'p-block',
    prompt: 'First ionization enthalpy order across Period 2 (Be, B, C, N, O):',
    options: ['N > O > C > Be > B', 'O > N > C > B > Be', 'N > C > O > Be > B', 'O > C > N > Be > B'],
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

export default function PeriodicTableBlitzGame({
  track,
  uid,
  username,
  displayName,
  onXpRecorded,
}: Props) {
  const deck = useMemo(() => PERIODIC_BANK, []);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [missedItems, setMissedItems] = useState<GameMissedItem[]>([]);
  const [xpSummary, setXpSummary] = useState<{ xp: number; warmup: boolean; reason?: string } | null>(null);
  const startedAtRef = useRef(Date.now());

  useEffect(() => {
    if (!finished) return;
    const elapsed = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000));
    void recordStudyGameCompletion({
      uid,
      username,
      displayName,
      track,
      gameId: 'periodic-blitz',
      correctCount: score,
      totalQuestions: deck.length,
      elapsedSeconds: elapsed,
    }).then((res) => {
      setXpSummary({ xp: res.xpAwarded, warmup: res.warmupMode, reason: res.reason });
      onXpRecorded(res.xpAwarded, res.warmupMode);
    });
  }, [finished, score, deck.length, uid, username, displayName, track, onXpRecorded]);

  const current = deck[idx];

  const handleSelect = (optIdx: number) => {
    if (picked !== null || finished) return;
    setPicked(optIdx);
    if (optIdx === current.correctIdx) {
      setScore((s) => s + 1);
      playSuccess();
    } else {
      setMissedItems((prev) => [
        ...prev,
        {
          id: `pt-${current.symbol}-${Date.now()}`,
          subject: 'Chemistry (Inorganic)',
          chapter: `Periodic Table · ${current.block}`,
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
    }, 550);
  };

  const reset = () => {
    startedAtRef.current = Date.now();
    setIdx(0);
    setScore(0);
    setPicked(null);
    setMissedItems([]);
    setFinished(false);
    setXpSummary(null);
  };

  if (finished) {
    return (
      <GameRoundSummary
        gameTitle="Periodic Table Blitz"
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
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#1D4ED8] text-white flex flex-col items-center justify-center font-mono shrink-0">
            <span className="text-[10px] opacity-80">{current.atomicNo}</span>
            <span className="text-xl font-black leading-none">{current.symbol}</span>
          </div>
          <div>
            <p className="font-mono text-[11px] font-bold uppercase text-[#1D4ED8] dark:text-[#22D3EE] inline-flex items-center gap-1">
              <Atom className="w-3.5 h-3.5" /> {current.block} · NCERT High-Yield
            </p>
            <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
              {current.name} ({idx + 1}/{deck.length})
            </h3>
          </div>
        </div>
        <span className="font-mono text-xs font-bold text-[#059669] dark:text-emerald-400">
          Score {score}/{deck.length}
        </span>
      </div>

      <p className="text-sm sm:text-base font-semibold text-[#0F172A] dark:text-white bg-[#F8FAFC] dark:bg-slate-950 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800">
        {current.prompt}
      </p>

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
              onClick={() => handleSelect(optIdx)}
              className={`min-h-[52px] p-3.5 rounded-xl border text-left text-sm font-medium text-[#0F172A] dark:text-white transition cursor-pointer ${style}`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}
