import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { RichMathText } from '../math/KatexFormula';
import type { GameExamTrack, GameMissedItem } from './gameEngine';
import { playSuccess } from '../../utils/soundEffects';

const OCR_MISTAKES_KEY = 'prepskm_ocr_mistakes_v1';

interface GameRoundSummaryProps {
  gameTitle: string;
  track: GameExamTrack;
  score: number;
  total: number;
  uid: string;
  xpSummary: { xp: number; warmup: boolean; reason?: string } | null;
  missedItems: GameMissedItem[];
  onReplay: () => void;
}

export function GameRoundSummary({
  gameTitle,
  track,
  score,
  total,
  uid,
  xpSummary,
  missedItems,
  onReplay,
}: GameRoundSummaryProps) {
  const [showMissed, setShowMissed] = useState(missedItems.length > 0);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;

  const handleSaveMissed = async () => {
    if (missedItems.length === 0 || saved || saving) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const raw = window.localStorage.getItem(OCR_MISTAKES_KEY);
      const prev = raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];

      const additions = missedItems.map((item, idx) => ({
        id: `game_${Date.now()}_${idx}`,
        questionText: item.question,
        extractedQuestion: item.question,
        subject: item.subject,
        chapter: item.chapter,
        topic: gameTitle,
        difficulty: 'Game Recall',
        steps: [
          `Your answer: ${item.yourAnswer}`,
          `Correct answer: ${item.correctAnswer}`,
          ...(item.note ? [item.note] : []),
        ],
        finalAnswer: item.correctAnswer,
        examShortcut: item.note || 'Revise this formula/fact in your Mistake Notebook.',
        examTipHinglish: item.note || 'Revise this formula/fact in your Mistake Notebook.',
        commonTrap: `Picked "${item.yourAnswer}" instead of "${item.correctAnswer}" under timer pressure.`,
        commonMistake: `Picked "${item.yourAnswer}" instead of "${item.correctAnswer}" under timer pressure.`,
        savedAtIso: nowIso,
      }));

      window.localStorage.setItem(
        OCR_MISTAKES_KEY,
        JSON.stringify([...additions, ...prev].slice(0, 100))
      );

      if (uid && uid !== 'guest-local') {
        await Promise.all(
          additions.map((entry) =>
            setDoc(doc(db, 'users', uid, 'mistakes', entry.id), {
              id: entry.id,
              source: 'study_game',
              subject: entry.subject.slice(0, 80),
              chapter: entry.chapter.slice(0, 140),
              topic: gameTitle.slice(0, 120),
              questionText: entry.questionText.slice(0, 1500),
              finalAnswer: entry.finalAnswer.slice(0, 500),
              examTipHinglish: entry.examTipHinglish.slice(0, 500),
              commonMistake: entry.commonMistake.slice(0, 500),
              steps: entry.steps.slice(0, 6).map((s) => s.slice(0, 500)),
              errorTag: 'Formula',
              createdAt: serverTimestamp(),
            }).catch(() => undefined)
          )
        );
      }

      setSaved(true);
      playSuccess();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <div className="text-center space-y-2">
        <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
        <h3 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
          {gameTitle} Complete — {score}/{total} ({accuracy}%)
        </h3>
        <p className="text-sm text-[#475569] dark:text-slate-300">
          {xpSummary?.warmup
            ? 'Daily 150 XP game cap reached — played in Warmup Mode (0 XP).'
            : xpSummary && xpSummary.xp > 0
              ? `Earned +${xpSummary.xp} verified XP toward your ${track === 'All' ? 'Overall' : track} leaderboard rank.`
              : xpSummary?.reason || 'Score ≥ 60% accuracy to earn verified Study Game XP.'}
        </p>
      </div>

      {/* Warmup Mode CTA to CBT Mocks & DPPs */}
      {xpSummary?.warmup && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/60 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#0F172A] dark:text-slate-200">
            <p className="font-bold">Want to earn up to 1,150+ more XP today?</p>
            <p className="text-slate-600 dark:text-slate-400">
              CBT Mocks (750 XP/day) and Chapter DPPs (400 XP/day) give the highest rank boost.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/cbt-mocks"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Target className="w-3.5 h-3.5" /> Take CBT Mock
            </Link>
            <Link
              to="/dpp"
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-[#F97316]" /> Solve Chapter DPP
            </Link>
          </div>
        </div>
      )}

      {/* Primary Action Row */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onReplay}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Play Again
        </button>

        {missedItems.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowMissed((v) => !v)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-slate-700 text-[#0F172A] dark:text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Review Missed ({missedItems.length})</span>
              {showMissed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            <button
              type="button"
              disabled={saved || saving}
              onClick={() => void handleSaveMissed()}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                saved
                  ? 'bg-[#059669]/15 text-[#059669] dark:text-emerald-400 border border-[#059669]/30'
                  : 'bg-[#059669] hover:bg-[#047857] text-white'
              }`}
            >
              {saved ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Saved to Mistake Notebook
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" />
                  Save to Mistake Notebook
                </>
              )}
            </button>
          </>
        )}
      </div>

      {/* Review Missed Questions List */}
      {showMissed && missedItems.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-left">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Missed Questions Review ({missedItems.length})
          </p>
          {missedItems.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 space-y-1.5"
            >
              <p className="font-mono text-[10px] font-bold uppercase text-slate-500">
                {item.subject} · {item.chapter}
              </p>
              <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
                <RichMathText text={item.question} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs pt-1">
                <span className="text-rose-600 dark:text-rose-400">
                  Your pick: <RichMathText text={item.yourAnswer} />
                </span>
                <span className="text-[#059669] dark:text-emerald-400 font-bold">
                  Correct: <RichMathText text={item.correctAnswer} />
                </span>
              </div>
              {item.note && (
                <p className="text-xs text-slate-600 dark:text-slate-400">{item.note}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
