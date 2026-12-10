import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eraser,
  Flag,
  RotateCcw,
  Send,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import {
  evaluateBankSession,
  type BankUserResponse,
  type QuestionType,
  type StoredBankQuestion,
} from '../../utils/questionBankBundle';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface QuestionBankTestPlayerProps {
  title: string;
  mode: 'DPP' | 'MOCK';
  questions: StoredBankQuestion[];
  durationMinutes: number;
  onExit: () => void;
}

const OPTIONS = ['A', 'B', 'C', 'D'] as const;

const TYPE_BADGE: Record<QuestionType, { label: string; cls: string }> = {
  SCQ: {
    label: 'Single Choice (SCQ)',
    cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },
  MCQ: {
    label: 'Multi-Correct (MCQ)',
    cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  NUMERICAL: {
    label: 'Numerical Value',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  AR: {
    label: 'Assertion–Reason (AR)',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
};

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatResponseDisplay(value: BankUserResponse): string {
  if (value === null || value === undefined) return 'Not Answered';
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : 'Not Answered';
  return value.trim() ? value.trim() : 'Not Answered';
}

function isAnsweredResponse(value: BankUserResponse): boolean {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  return value.trim().length > 0;
}

export function QuestionBankTestPlayer({
  title,
  mode,
  questions,
  durationMinutes,
  onExit,
}: QuestionBankTestPlayerProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, BankUserResponse>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.max(60, durationMinutes * 60));
  const [zoomImage, setZoomImage] = useState<{ src: string; caption: string } | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'partial' | 'wrong' | 'unanswered'>('all');

  useEffect(() => {
    if (submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setSubmitted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [submitted]);

  const currentQuestion = questions[currentIdx];

  const evaluation = useMemo(() => {
    if (!submitted) return null;
    return evaluateBankSession(questions, responses);
  }, [questions, responses, submitted]);

  const answeredCount = useMemo(
    () => questions.filter((q) => isAnsweredResponse(responses[q.id] ?? null)).length,
    [questions, responses]
  );

  const handleSetSingleOption = (qId: string, opt: string) => {
    playClick();
    setResponses((prev) => ({ ...prev, [qId]: opt }));
  };

  const handleToggleMultiOption = (qId: string, opt: string) => {
    playClick();
    setResponses((prev) => {
      const existing = Array.isArray(prev[qId]) ? (prev[qId] as string[]) : [];
      const next = existing.includes(opt)
        ? existing.filter((x) => x !== opt)
        : [...existing, opt].sort();
      return { ...prev, [qId]: next };
    });
  };

  const handleSetNumerical = (qId: string, val: string) => {
    setResponses((prev) => ({ ...prev, [qId]: val }));
  };

  const handleClearCurrent = () => {
    if (!currentQuestion) return;
    playClick();
    setResponses((prev) => ({
      ...prev,
      [currentQuestion.id]: currentQuestion.type === 'MCQ' ? [] : null,
    }));
  };

  const handleSubmit = () => {
    playSuccess();
    setSubmitted(true);
  };

  const handleRetake = () => {
    playClick();
    setResponses({});
    setMarkedForReview({});
    setCurrentIdx(0);
    setSecondsLeft(Math.max(60, durationMinutes * 60));
    setSubmitted(false);
    setReviewFilter('all');
  };

  if (!currentQuestion) {
    return (
      <ReusableCard className="p-8 text-center space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">No questions selected for this session.</p>
        <ReusableButton size="sm" onClick={onExit}>
          Back
        </ReusableButton>
      </ReusableCard>
    );
  }

  // =============================================
  // RESULT & SIDE-BY-SIDE SOLUTION REVIEW SCREEN
  // =============================================
  if (submitted && evaluation) {
    const filteredReviewQuestions = questions.filter((q) => {
      if (reviewFilter === 'all') return true;
      return evaluation.byQuestion[q.id]?.status === reviewFilter;
    });

    return (
      <div className="space-y-6" data-testid="qbank-result-screen">
        <ReusableCard className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {mode === 'DPP' ? 'Question Storage DPP Completed' : 'Question Storage CBT Mock Completed'}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-[#0F214D] dark:text-white mt-0.5">
                {title}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ReusableButton variant="secondary" size="sm" onClick={handleRetake}>
                <RotateCcw className="w-4 h-4" />
                Retake Session
              </ReusableButton>
              <ReusableButton size="sm" onClick={onExit}>
                <ArrowLeft className="w-4 h-4" />
                Back to {mode === 'DPP' ? 'DPPs' : 'CBT Mocks'}
              </ReusableButton>
            </div>
          </div>

          {/* Score KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-4">
              <p className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">Score</p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F214D] dark:text-white mt-1" data-testid="qbank-total-score">
                {evaluation.totalScore} / {evaluation.maxScore}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4">
              <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">Correct</p>
              <p className="font-display text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">
                {evaluation.correctCount}
              </p>
            </div>
            <div className="rounded-xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 p-4">
              <p className="text-xs font-bold uppercase text-violet-700 dark:text-violet-300">Partial (MCQ)</p>
              <p className="font-display text-2xl font-extrabold text-violet-700 dark:text-violet-300 mt-1">
                {evaluation.partialCount}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4">
              <p className="text-xs font-bold uppercase text-rose-700 dark:text-rose-300">Incorrect</p>
              <p className="font-display text-2xl font-extrabold text-rose-700 dark:text-rose-300 mt-1">
                {evaluation.wrongCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4">
              <p className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">Accuracy</p>
              <p className="font-display text-2xl font-extrabold text-[#0F214D] dark:text-white mt-1">
                {evaluation.accuracyPercent}%
              </p>
            </div>
          </div>

          {/* Filter Pills for Review */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${questions.length})` },
                { id: 'correct', label: `Correct (${evaluation.correctCount})` },
                { id: 'partial', label: `Partial (${evaluation.partialCount})` },
                { id: 'wrong', label: `Wrong (${evaluation.wrongCount})` },
                { id: 'unanswered', label: `Unanswered (${evaluation.unansweredCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReviewFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  reviewFilter === tab.id
                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </ReusableCard>

        {/* Side-by-Side Question (Left) & Solution (Right) Cards */}
        <div className="space-y-5">
          {filteredReviewQuestions.map((q) => {
            const qEval = evaluation.byQuestion[q.id];
            const originalIndex = questions.findIndex((item) => item.id === q.id);
            const badge = TYPE_BADGE[q.type];
            const statusColor =
              qEval.status === 'correct'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                : qEval.status === 'partial'
                  ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30'
                  : qEval.status === 'wrong'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';

            return (
              <ReusableCard key={q.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#0F214D] dark:text-white">
                      Q{originalIndex + 1} ({q.id})
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-xs font-bold ${badge.cls}`}>
                      {q.type}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {q.subject} · {q.topic}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
                      {q.difficulty}
                    </span>
                  </div>

                  <span className={`px-3 py-1 rounded-lg border text-xs font-extrabold ${statusColor}`}>
                    {qEval.status === 'correct' && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />}
                    {qEval.status === 'wrong' && <XCircle className="w-3.5 h-3.5 inline mr-1" />}
                    {qEval.status.toUpperCase()} · {qEval.marksAwarded > 0 ? `+${qEval.marksAwarded}` : qEval.marksAwarded} Marks
                  </span>
                </div>

                {/* User Response vs Correct Answer Summary Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-bold uppercase">
                      Your Response
                    </span>
                    <strong className="text-[#0F214D] dark:text-white font-mono">
                      {formatResponseDisplay(qEval.userAnswer)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5">
                    <span className="text-emerald-700 dark:text-emerald-300 block text-[11px] font-bold uppercase">
                      Correct Answer
                    </span>
                    <strong className="text-emerald-800 dark:text-emerald-200 font-mono">
                      {formatResponseDisplay(qEval.correctAnswer)}
                      {q.type === 'NUMERICAL' && q.answerRange
                        ? ` (Accepted: ${q.answerRange.min} – ${q.answerRange.max})`
                        : ''}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-bold uppercase">
                      Marks Awarded
                    </span>
                    <strong className="text-[#0F214D] dark:text-white font-mono">
                      {qEval.marksAwarded > 0 ? `+${qEval.marksAwarded}` : qEval.marksAwarded} / +{qEval.maxMarks}
                      {q.type === 'MCQ' ? ` (Wrong: ${q.marks.wrong}, Partial: +${q.marks.partial ?? 1})` : ` (Wrong: ${q.marks.wrong})`}
                    </strong>
                  </div>
                </div>

                {/* Spec Requirement: questionUrl on the LEFT and solutionUrl on the RIGHT */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid={`qbank-side-by-side-${q.id}`}>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                        Question ({q.id})
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomImage({ src: q.questionUrl, caption: `Question ${originalIndex + 1} (${q.id})` })}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-700"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        Zoom
                      </button>
                    </div>
                    <img
                      src={q.questionUrl}
                      alt={`Question ${originalIndex + 1}`}
                      className="w-full max-h-[380px] object-contain rounded-lg"
                    />
                  </div>

                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                        Step-by-Step Solution ({q.id})
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomImage({ src: q.solutionUrl, caption: `Solution ${originalIndex + 1} (${q.id})` })}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        Zoom
                      </button>
                    </div>
                    <img
                      src={q.solutionUrl}
                      alt={`Solution ${originalIndex + 1}`}
                      className="w-full max-h-[380px] object-contain rounded-lg"
                    />
                  </div>
                </div>
              </ReusableCard>
            );
          })}
        </div>

        {/* Lightbox Zoom */}
        {zoomImage && (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setZoomImage(null)}
          >
            <div
              className="max-w-4xl w-full bg-white rounded-2xl p-4 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <p className="font-bold text-sm text-slate-900">{zoomImage.caption}</p>
                <button
                  type="button"
                  onClick={() => setZoomImage(null)}
                  aria-label="Close zoom preview"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <img src={zoomImage.src} alt={zoomImage.caption} className="w-full max-h-[80vh] object-contain" />
            </div>
          </div>
        )}
      </div>
    );
  }

  // =============================================
  // ACTIVE EXAM / DPP PLAYER SCREEN
  // =============================================
  const currentResp = responses[currentQuestion.id] ?? null;
  const badge = TYPE_BADGE[currentQuestion.type];

  return (
    <div className="space-y-5" data-testid="qbank-active-player">
      {/* Top Bar */}
      <ReusableCard padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ReusableButton variant="secondary" size="sm" onClick={onExit}>
              <ArrowLeft className="w-4 h-4" />
              Exit
            </ReusableButton>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {mode === 'DPP' ? 'Custom Question Storage DPP' : 'NTA CBT Mock — Question Storage'}
              </p>
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#0F214D] dark:text-white">
                {title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-mono font-extrabold text-[#0F214D] dark:text-white">
              <Clock className="w-4 h-4 text-amber-500" />
              {formatTimer(secondsLeft)}
            </div>
            <ReusableButton size="sm" onClick={handleSubmit} data-testid="qbank-submit-btn">
              <Send className="w-4 h-4" />
              Submit ({answeredCount}/{questions.length})
            </ReusableButton>
          </div>
        </div>
      </ReusableCard>

      {/* Main Split: Question & Controls (Left) + Palette (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <ReusableCard className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* Question Metadata Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-extrabold text-base text-[#0F214D] dark:text-white">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${badge.cls}`}>
                {badge.label}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                {currentQuestion.difficulty}
              </span>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
              +{currentQuestion.marks.correct} / {currentQuestion.marks.wrong}
              {currentQuestion.type === 'MCQ' ? ` · Partial +${currentQuestion.marks.partial ?? 1}` : ''}
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {currentQuestion.subject} → {currentQuestion.chapter} → <strong className="text-slate-700 dark:text-slate-200">{currentQuestion.topic}</strong>
          </p>

          {/* Question Crop Image */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-3 sm:p-4 relative">
            <button
              type="button"
              onClick={() =>
                setZoomImage({
                  src: currentQuestion.questionUrl,
                  caption: `Question ${currentIdx + 1} (${currentQuestion.id})`,
                })
              }
              aria-label="Zoom question image"
              className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              Zoom
            </button>
            <img
              src={currentQuestion.questionUrl}
              alt={`Question ${currentIdx + 1}`}
              className="w-full max-h-[430px] object-contain mx-auto"
            />
          </div>

          {/* Type-Specific Answer Controls */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
            {(currentQuestion.type === 'SCQ' || currentQuestion.type === 'AR') && (
              <>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {currentQuestion.type === 'AR'
                    ? 'Select Single Assertion–Reason Option (A, B, C, or D)'
                    : 'Select Single Correct Option (A, B, C, or D)'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="radiogroup" aria-label="Single choice options">
                  {OPTIONS.map((opt) => {
                    const checked = currentResp === opt;
                    return (
                      <label
                        key={opt}
                        className={`flex items-center justify-center gap-2.5 min-h-[48px] px-4 rounded-xl border-2 font-display font-extrabold text-base cursor-pointer transition-all ${
                          checked
                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F214D] dark:text-white hover:border-[#1D4ED8]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-radio-${currentQuestion.id}`}
                          value={opt}
                          checked={checked}
                          onChange={() => handleSetSingleOption(currentQuestion.id, opt)}
                          className="sr-only"
                        />
                        Option {opt}
                      </label>
                    );
                  })}
                </div>
              </>
            )}

            {currentQuestion.type === 'MCQ' && (
              <>
                <p className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                  Multi-Correct (Check ALL Correct Options — JEE Advanced Partial Marking Enabled)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="group" aria-label="Multiple correct options">
                  {OPTIONS.map((opt) => {
                    const selectedList = Array.isArray(currentResp) ? currentResp : [];
                    const checked = selectedList.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={`flex items-center justify-center gap-2.5 min-h-[48px] px-4 rounded-xl border-2 font-display font-extrabold text-base cursor-pointer transition-all ${
                          checked
                            ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F214D] dark:text-white hover:border-violet-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          value={opt}
                          checked={checked}
                          onChange={() => handleToggleMultiOption(currentQuestion.id, opt)}
                          className="w-4 h-4 accent-white"
                        />
                        Option {opt}
                      </label>
                    );
                  })}
                </div>
              </>
            )}

            {currentQuestion.type === 'NUMERICAL' && (
              <>
                <label
                  htmlFor={`q-num-${currentQuestion.id}`}
                  className="block text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300"
                >
                  Enter Numerical Answer (Integer or Decimal)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    id={`q-num-${currentQuestion.id}`}
                    type="number"
                    step="any"
                    inputMode="decimal"
                    placeholder="e.g. 13 or 2.42"
                    value={typeof currentResp === 'string' ? currentResp : ''}
                    onChange={(e) => handleSetNumerical(currentQuestion.id, e.target.value)}
                    className="w-full sm:w-64 px-4 py-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-lg font-extrabold text-[#0F214D] dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                  {currentQuestion.answerRange && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Tolerance range enabled for grading
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <ReusableButton
                variant="secondary"
                size="sm"
                onClick={handleClearCurrent}
              >
                <Eraser className="w-4 h-4" />
                Clear
              </ReusableButton>
              <ReusableButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  playClick();
                  setMarkedForReview((prev) => ({
                    ...prev,
                    [currentQuestion.id]: !prev[currentQuestion.id],
                  }));
                }}
              >
                <Flag className="w-4 h-4" />
                {markedForReview[currentQuestion.id] ? 'Unmark Review' : 'Mark for Review'}
              </ReusableButton>
            </div>

            <div className="flex items-center gap-2">
              <ReusableButton
                variant="secondary"
                size="sm"
                disabled={currentIdx === 0}
                onClick={() => {
                  playClick();
                  setCurrentIdx((i) => Math.max(0, i - 1));
                }}
              >
                <ArrowLeft className="w-4 h-4" />
                Previous
              </ReusableButton>
              {currentIdx < questions.length - 1 ? (
                <ReusableButton
                  size="sm"
                  onClick={() => {
                    playClick();
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                  }}
                >
                  Save & Next
                  <ArrowRight className="w-4 h-4" />
                </ReusableButton>
              ) : (
                <ReusableButton size="sm" onClick={handleSubmit}>
                  <Send className="w-4 h-4" />
                  Finish & Submit
                </ReusableButton>
              )}
            </div>
          </div>
        </ReusableCard>

        {/* Right Question Palette */}
        <ReusableCard className="lg:col-span-4 xl:col-span-3 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-[#0F214D] dark:text-white">
              Question Palette
            </h3>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {answeredCount}/{questions.length} done
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const answered = isAnsweredResponse(responses[q.id] ?? null);
              const flagged = Boolean(markedForReview[q.id]);
              const active = idx === currentIdx;

              const colorCls = flagged
                ? 'bg-violet-600 text-white border-violet-600'
                : answered
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    playClick();
                    setCurrentIdx(idx);
                  }}
                  aria-label={`Jump to question ${idx + 1} (${q.type})`}
                  className={`h-10 rounded-lg border text-xs font-extrabold transition-all ${colorCls} ${
                    active ? 'ring-2 ring-[#1D4ED8] ring-offset-2 dark:ring-offset-slate-950' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
              Answered ({answeredCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-violet-600 inline-block" />
              Marked for Review ({Object.values(markedForReview).filter(Boolean).length})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-slate-300 dark:bg-slate-700 inline-block" />
              Unanswered ({questions.length - answeredCount})
            </div>
          </div>
        </ReusableCard>
      </div>

      {/* Lightbox Zoom */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="font-bold text-sm text-slate-900">{zoomImage.caption}</p>
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                aria-label="Close zoom preview"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={zoomImage.src} alt={zoomImage.caption} className="w-full max-h-[80vh] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
