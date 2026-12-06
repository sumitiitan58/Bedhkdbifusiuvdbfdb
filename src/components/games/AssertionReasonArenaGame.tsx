import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Scale } from 'lucide-react';
import { recordStudyGameCompletion, type GameExamTrack, type GameMissedItem } from './gameEngine';
import { GameRoundSummary } from './GameRoundSummary';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface AssertionItem {
  id: string;
  subject: string;
  assertion: string;
  reason: string;
  correctIdx: 0 | 1 | 2 | 3;
  explanation: string;
}

const AR_OPTIONS = [
  'Both A and R are true, and R is the correct explanation of A',
  'Both A and R are true, but R is NOT the correct explanation of A',
  'A is true, but R is false',
  'A is false, but R is true',
];

const AR_BANK: AssertionItem[] = [
  {
    id: 'ar-1',
    subject: 'Biology (NEET / CBSE)',
    assertion: 'DNA replication is semiconservative in nature.',
    reason: 'Each newly formed DNA duplex contains one parental strand and one newly synthesized strand.',
    correctIdx: 0,
    explanation: 'Meselson and Stahl proved semiconservative replication where each daughter DNA preserves one parent strand.',
  },
  {
    id: 'ar-2',
    subject: 'Physics (JEE / BSEB)',
    assertion: 'Inside a hollow charged conductor in electrostatic equilibrium, electric field is zero.',
    reason: 'Electric potential inside the cavity is also always zero.',
    correctIdx: 2,
    explanation: 'Electric field is zero inside, so potential is constant (equal to surface potential), NOT necessarily zero.',
  },
  {
    id: 'ar-3',
    subject: 'Chemistry (NCERT)',
    assertion: 'Order of a reaction can be zero or fractional.',
    reason: 'Molecularity of an elementary reaction can also be zero.',
    correctIdx: 2,
    explanation: 'Order is experimental and can be zero/fractional, whereas molecularity is always a positive integer (1, 2, or 3).',
  },
  {
    id: 'ar-4',
    subject: 'Physics (Optics)',
    assertion: 'Diamond sparkles brilliantly when cut at specific angles.',
    reason: 'Diamond has a high refractive index (~2.42) giving a very small critical angle (~24.4°).',
    correctIdx: 0,
    explanation: 'Small critical angle causes repeated total internal reflection inside the cut facets.',
  },
  {
    id: 'ar-5',
    subject: 'Chemistry (Organic)',
    assertion: 'Aniline does not undergo Friedel-Crafts alkylation readily.',
    reason: 'Aniline forms a salt with Lewis acid AlCl₃, converting -NH₂ into strongly deactivating -NH₂⁺AlCl₃⁻.',
    correctIdx: 0,
    explanation: 'The positively charged nitrogen group strongly deactivates the benzene ring toward electrophilic substitution.',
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

export default function AssertionReasonArenaGame({
  track,
  uid,
  username,
  displayName,
  onXpRecorded,
}: Props) {
  const deck = useMemo(() => AR_BANK, []);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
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
      gameId: 'assertion-reason',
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
          id: `${current.id}-${Date.now()}`,
          subject: current.subject,
          chapter: 'Assertion-Reason Logic',
          question: `A: ${current.assertion} | R: ${current.reason}`,
          yourAnswer: AR_OPTIONS[optIdx] ?? 'Skipped',
          correctAnswer: AR_OPTIONS[current.correctIdx],
          note: current.explanation,
        },
      ]);
      playClick();
    }
  };

  const handleNext = () => {
    setPicked(null);
    if (idx + 1 >= deck.length) {
      setFinished(true);
    } else {
      setIdx((v) => v + 1);
    }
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
        gameTitle="Assertion-Reason Arena"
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
          <Scale className="w-3.5 h-3.5" /> {current.subject} · {idx + 1}/{deck.length}
        </span>
        <span className="font-mono text-xs font-bold text-[#059669] dark:text-emerald-400">
          Score {score}/{deck.length}
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800">
          <p className="font-mono text-[10px] font-bold uppercase text-[#1D4ED8] dark:text-[#22D3EE]">
            Assertion (A)
          </p>
          <p className="text-sm font-semibold text-[#0F172A] dark:text-white mt-1">{current.assertion}</p>
        </div>
        <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800">
          <p className="font-mono text-[10px] font-bold uppercase text-[#059669] dark:text-emerald-400">
            Reason (R)
          </p>
          <p className="text-sm font-semibold text-[#0F172A] dark:text-white mt-1">{current.reason}</p>
        </div>
      </div>

      <div className="space-y-2">
        {AR_OPTIONS.map((opt, optIdx) => {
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
              className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-xs sm:text-sm font-medium text-[#0F172A] dark:text-white transition cursor-pointer ${style}`}
            >
              <strong className="font-mono mr-2">{['A', 'B', 'C', 'D'][optIdx]}.</strong>
              {opt}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#0F172A] dark:text-slate-200 flex items-start gap-2 flex-1">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <span>{current.explanation}</span>
          </p>
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer shrink-0"
          >
            {idx + 1 >= deck.length ? 'See Result' : 'Next Pair →'}
          </button>
        </div>
      )}
    </div>
  );
}
