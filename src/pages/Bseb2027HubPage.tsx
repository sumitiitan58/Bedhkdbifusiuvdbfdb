import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import {
  BSEB_SUBJECT_CODE_HUB,
  TOP_15_FLAGSHIP_CHAPTERS,
  generateBsebOmrPaper,
} from '../data/top15FlagshipData';
import { recordRealStudyActivity } from '../utils/earnedStreak';
import { playClick, playSuccess } from '../utils/soundEffects';

type HubTab = 'omr' | 'grader' | 'bridge';

async function compressPhotoToWebp(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', 0.72);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', 0.76);
}

export default function Bseb2027HubPage() {
  const [activeTab, setActiveTab] = useState<HubTab>('omr');

  // === TAB 1: BSEB 50% OMR + 100% Double-Choice Simulator ===
  const [omrMode, setOmrMode] = useState<'70-35' | '100-50'>('70-35');
  const totalQ = omrMode === '70-35' ? 70 : 100;
  const maxEval = omrMode === '70-35' ? 35 : 50;
  const omrPaper = useMemo(() => generateBsebOmrPaper(totalQ), [totalQ]);
  const [omrAnswers, setOmrAnswers] = useState<Record<number, number>>({});
  const [activeQNo, setActiveQNo] = useState<number>(1);
  const [bubbleGuardLocked, setBubbleGuardLocked] = useState<boolean>(true);
  const [omrSubmitted, setOmrSubmitted] = useState<boolean>(false);
  const [guardWarning, setGuardWarning] = useState<string | null>(null);

  const attemptedQNos = useMemo(
    () =>
      Object.keys(omrAnswers)
        .map(Number)
        .sort((a, b) => a - b),
    [omrAnswers]
  );

  const handleOmrSelect = (qNo: number, optIdx: number) => {
    playClick();
    setGuardWarning(null);
    const alreadyAnswered = omrAnswers[qNo] !== undefined;
    if (!alreadyAnswered && attemptedQNos.length >= maxEval && bubbleGuardLocked) {
      setGuardWarning(
        `Over-Attempt Guard Active! BSEB evaluates ONLY the first ${maxEval} filled OMR bubbles out of ${totalQ}. Clear an earlier bubble or unlock guard to test over-attempt penalty.`
      );
      return;
    }
    setOmrAnswers((prev) => ({ ...prev, [qNo]: optIdx }));
  };

  const handleClearBubble = (qNo: number) => {
    playClick();
    setOmrAnswers((prev) => {
      const copy = { ...prev };
      delete copy[qNo];
      return copy;
    });
    setGuardWarning(null);
  };

  const omrResult = useMemo(() => {
    const firstEvaluated = attemptedQNos.slice(0, maxEval);
    const ignoredOverflow = attemptedQNos.slice(maxEval);
    let evaluatedCorrect = 0;
    let overflowCorrectLost = 0;

    for (const qNo of firstEvaluated) {
      const q = omrPaper[qNo - 1];
      if (q && omrAnswers[qNo] === q.correctIndex) evaluatedCorrect++;
    }
    for (const qNo of ignoredOverflow) {
      const q = omrPaper[qNo - 1];
      if (q && omrAnswers[qNo] === q.correctIndex) overflowCorrectLost++;
    }

    const skippedTraps = omrPaper.filter(
      (q) => q.difficulty === 'Trap' && omrAnswers[q.qNo] === undefined
    ).length;

    return {
      evaluatedCount: firstEvaluated.length,
      ignoredCount: ignoredOverflow.length,
      evaluatedCorrect,
      overflowCorrectLost,
      skippedTraps,
      accuracy:
        firstEvaluated.length > 0
          ? Math.round((evaluatedCorrect / firstEvaluated.length) * 100)
          : 0,
    };
  }, [attemptedQNos, maxEval, omrAnswers, omrPaper]);

  const handleSubmitOmr = () => {
    playSuccess();
    recordRealStudyActivity('mock');
    setOmrSubmitted(true);
  };

  const handleResetOmr = (nextMode: '70-35' | '100-50' = omrMode) => {
    playClick();
    setOmrMode(nextMode);
    setOmrAnswers({});
    setActiveQNo(1);
    setOmrSubmitted(false);
    setGuardWarning(null);
  };

  // === TAB 2: AI Subjective 2M/5M & CBSE Step-Marking Grader ===
  const [boardRubric, setBoardRubric] = useState<'bseb-2m' | 'bseb-5m' | 'cbse-5m'>('bseb-5m');
  const [graderLang, setGraderLang] = useState<'Hinglish' | 'Hindi' | 'English'>('Hinglish');
  const [subjectiveQuestion, setSubjectiveQuestion] = useState(
    'State Gauss Law in electrostatics and derive the electric field due to an infinitely long straight uniformly charged wire.'
  );
  const [studentAnswer, setStudentAnswer] = useState('');
  const [answerPhoto, setAnswerPhoto] = useState<string | null>(null);
  const [gradingLoading, setGradingLoading] = useState(false);
  const [gradeOutput, setGradeOutput] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressPhotoToWebp(file);
      setAnswerPhoto(compressed);
    } catch {
      // ignore
    }
  };

  const handleGradeAnswer = async () => {
    if (!studentAnswer.trim() && !answerPhoto) return;
    playClick();
    setGradingLoading(true);
    setGradeOutput(null);

    const maxMarks = boardRubric === 'bseb-2m' ? 2 : 5;
    const rubricLabel =
      boardRubric === 'bseb-2m'
        ? 'Bihar Board (BSEB) 2-Mark Short Question Rubric'
        : boardRubric === 'bseb-5m'
          ? 'Bihar Board (BSEB) 5-Mark Long Derivation Rubric'
          : 'CBSE 2026-27 Official Step-Marking Scheme (5 Marks)';

    try {
      const res = await fetch('/api/preps-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'subjective-grader',
          language: graderLang,
          imageDataUrl: answerPhoto || undefined,
          prompt: `Grade this student answer strictly out of ${maxMarks} marks using ${rubricLabel}. Reply in ${graderLang} with:\n1. Total Score (X/${maxMarks})\n2. Step-by-Step Marking Breakdown (Formula, Diagram/Keywords, Final Result)\n3. Missing Keywords / Examiner Tips.\n\nQuestion: ${subjectiveQuestion}\nStudent Answer: ${studentAnswer || '(See uploaded handwritten answer image)'}`,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        solution?: { steps?: string[]; finalAnswer?: string; hint?: string };
      };
      if (data.reply) {
        setGradeOutput(data.reply);
      } else if (data.solution) {
        setGradeOutput(
          `${data.solution.finalAnswer ?? ''}\n\n${(data.solution.steps ?? []).join('\n')}`
        );
      } else {
        throw new Error('Fallback rubric');
      }
      recordRealStudyActivity('task');
    } catch {
      const wordCount = studentAnswer.trim().split(/\s+/).filter(Boolean).length;
      const hasFormula = /=|ε|phi|flux|gauss|integral|2π|lambda|λ/i.test(studentAnswer);
      const estScore = Math.min(
        maxMarks,
        Math.max(1, (hasFormula ? Math.ceil(maxMarks * 0.6) : 1) + (wordCount > 25 ? 1 : 0))
      );
      setGradeOutput(
        `Estimated Score: ${estScore}/${maxMarks} (${rubricLabel})\n\n` +
          `• Statement & Formula (${hasFormula ? '1.5/2' : '0.5/2'}): ${
            hasFormula
              ? 'Key equation detected cleanly.'
              : 'Write the explicit formula ∮ E·dA = q_in / ε₀ first for guaranteed step marks.'
          }\n` +
          `• Diagram & Symmetry (${wordCount > 25 ? '1.5/2' : '0.5/2'}): Always draw a clean Gaussian cylinder showing E ∥ dA on curved surface and E ⊥ dA on flat caps.\n` +
          `• Examiner Tip: Box the final expression E = λ / (2πε₀r) with SI units (N/C) to lock full ${maxMarks}/${maxMarks} marks.`
      );
    } finally {
      setGradingLoading(false);
    }
  };

  // === TAB 3: 3-Tier Chapter Bridge & Subject-Code Hub ===
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(TOP_15_FLAGSHIP_CHAPTERS[0].id);
  const [tierTab, setTierTab] = useState<'board' | 'competency' | 'pyq'>('board');
  const [flippedCardIdx, setFlippedCardIdx] = useState<number | null>(null);

  const filteredChapters = useMemo(
    () =>
      subjectFilter === 'All'
        ? TOP_15_FLAGSHIP_CHAPTERS
        : TOP_15_FLAGSHIP_CHAPTERS.filter((c) => c.subject === subjectFilter),
    [subjectFilter]
  );

  const activeChapter =
    TOP_15_FLAGSHIP_CHAPTERS.find((c) => c.id === selectedChapterId) ?? TOP_15_FLAGSHIP_CHAPTERS[0];

  const currentOmrQ = omrPaper[activeQNo - 1] ?? omrPaper[0];

  return (
    <PageLayout>
      <SeoHead
        title="BSEB 50% OMR Simulator & CBSE 2027 Bridge | Prepskm"
        description="Free Bihar Board (BSEB) 70-choose-35 & 100-choose-50 OMR Over-Attempt Guard simulator, AI 2M/5M step-marking grader, official subject codes (110, 112, 117, 119), and 3-Tier Chapter Bridge."
        canonicalPath="/bseb-2027"
      />

      <ResponsiveContainer className="py-6 sm:py-8 space-y-6">
        {/* Header */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Bihar Board (BSEB) &amp; CBSE 2027 Bridge
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-white">
              BSEB 50% OMR Simulator, Step-Marking Grader &amp; 3-Tier Bridge
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Practice double-choice OMR bubble limit discipline (70→35 / 100→50), grade 2M/5M notebook answers, and bridge Board Core → NCERT Exemplar → JEE/NEET PYQs.
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'omr', label: 'BSEB 50% OMR', icon: ClipboardCheck },
                { id: 'grader', label: 'AI 2M/5M Grader', icon: Award },
                { id: 'bridge', label: '3-Tier Bridge & Codes', icon: Layers },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    playClick();
                    setActiveTab(t.id);
                  }}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors ${
                    activeTab === t.id
                      ? 'bg-[#1D4ED8] text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:text-[#1D4ED8]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* === TAB 1: BSEB 50% OMR + 100% DOUBLE-CHOICE SIMULATOR === */}
        {activeTab === 'omr' && (
          <div className="space-y-5">
            {/* Controls & Live Counter */}
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleResetOmr('70-35')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border ${
                    omrMode === '70-35'
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  70 Qs → Any 35 (Phy 117 / Chem / Bio 119)
                </button>
                <button
                  type="button"
                  onClick={() => handleResetOmr('100-50')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border ${
                    omrMode === '100-50'
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  100 Qs → Any 50 (Maths 110 / Sci 112)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-extrabold ${
                    attemptedQNos.length > maxEval
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : attemptedQNos.length === maxEval
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/50 dark:text-[#38BDF8]'
                  }`}
                >
                  Filled: {attemptedQNos.length} / {maxEval} Evaluated Limit
                </span>

                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setBubbleGuardLocked((v) => !v);
                    setGuardWarning(null);
                  }}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                    bubbleGuardLocked
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}
                >
                  {bubbleGuardLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>Over-Attempt Guard: {bubbleGuardLocked ? 'ON' : 'OFF (Simulate Risk)'}</span>
                </button>
              </div>
            </div>

            {guardWarning && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200"
              >
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p>{guardWarning}</p>
              </div>
            )}

            {omrSubmitted ? (
              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                    BSEB OMR Smart Skip &amp; Evaluation Report
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleResetOmr(omrMode)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>New OMR Drill</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      Official BSEB Score
                    </p>
                    <p className="font-mono text-2xl font-extrabold text-[#1D4ED8] dark:text-[#38BDF8] mt-1">
                      {omrResult.evaluatedCorrect} / {maxEval}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      Evaluated Accuracy
                    </p>
                    <p className="font-mono text-2xl font-extrabold text-[#059669] mt-1">
                      {omrResult.accuracy}%
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      Trap Qs Smartly Skipped
                    </p>
                    <p className="font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                      {omrResult.skippedTraps}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      Overflow Bubbles Ignored
                    </p>
                    <p className="font-mono text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                      {omrResult.ignoredCount} ({omrResult.overflowCorrectLost} right lost)
                    </p>
                  </div>
                </div>

                {omrResult.ignoredCount > 0 && (
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <p>
                      You bubbled {attemptedQNos.length} questions, which exceeded the {maxEval} limit. Per official BSEB OMR rules, only your first {maxEval} answered questions in serial order were evaluated, causing {omrResult.overflowCorrectLost} correct answer(s) at the end to be discarded!
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Active Question Stage */}
                <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#0F172A] dark:text-white">
                      Q{currentOmrQ.qNo} of {totalQ} · {currentOmrQ.subject}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        currentOmrQ.difficulty === 'Trap'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      }`}
                    >
                      {currentOmrQ.difficulty === 'Trap' ? 'Smart-Skip Candidate' : currentOmrQ.difficulty}
                    </span>
                  </div>

                  <p className="text-[16px] font-semibold text-[#0F172A] dark:text-white leading-relaxed">
                    {currentOmrQ.question}
                  </p>

                  {/* Clean A/B/C/D OMR Bubbles */}
                  <div className="space-y-2.5">
                    {currentOmrQ.options.map((opt, idx) => {
                      const letter = ['A', 'B', 'C', 'D'][idx];
                      const selected = omrAnswers[currentOmrQ.qNo] === idx;
                      return (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => handleOmrSelect(currentOmrQ.qNo, idx)}
                          className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-[15px] flex items-center gap-3 transition-all ${
                            selected
                              ? 'border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-[#38BDF8] font-bold'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-extrabold shrink-0 ${
                              selected
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                : 'border-slate-400 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {letter}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={activeQNo <= 1}
                        onClick={() => setActiveQNo((n) => Math.max(1, n - 1))}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClearBubble(currentOmrQ.qNo)}
                        disabled={omrAnswers[currentOmrQ.qNo] === undefined}
                        className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-rose-600 disabled:opacity-40"
                      >
                        Clear Bubble
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={activeQNo >= totalQ}
                        onClick={() => setActiveQNo((n) => Math.min(totalQ, n + 1))}
                        className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                      >
                        Skip / Next →
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitOmr}
                        className="min-h-[44px] px-5 rounded-xl bg-[#059669] hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        Evaluate OMR ({Math.min(attemptedQNos.length, maxEval)}/{maxEval})
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live OMR Sheet Bubble Palette */}
                <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                      OMR Sheet Grid ({totalQ} Qs · First {maxEval} Checked)
                    </h2>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Tap any Q#
                    </span>
                  </div>
                  <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
                    {omrPaper.map((q) => {
                      const ans = omrAnswers[q.qNo];
                      const orderIdx = attemptedQNos.indexOf(q.qNo);
                      const isOverflow = orderIdx >= maxEval;
                      return (
                        <button
                          key={q.qNo}
                          type="button"
                          onClick={() => setActiveQNo(q.qNo)}
                          className={`h-9 rounded-lg font-mono text-xs font-bold border transition-all ${
                            activeQNo === q.qNo
                              ? 'ring-2 ring-[#1D4ED8] border-[#1D4ED8]'
                              : ''
                          } ${
                            ans === undefined
                              ? 'bg-slate-50 dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                              : isOverflow
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'bg-[#059669] border-[#059669] text-white'
                          }`}
                        >
                          {q.qNo}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#059669] mr-1" />
                    Evaluated (1–{maxEval}){' '}
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-600 ml-3 mr-1" />
                    Overflow Ignored by BSEB
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* === TAB 2: AI SUBJECTIVE 2M/5M & CBSE STEP-MARKING GRADER === */}
        {activeTab === 'grader' && (
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold text-[#0F172A] dark:text-white">
                  Preps AI Subjective 2M/5M &amp; CBSE 2026–27 Step-Marking Grader
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Type your derivation or upload a notebook photo for step-by-step rubric marks in Hindi, Hinglish, or English.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['bseb-2m', 'bseb-5m', 'cbse-5m'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setBoardRubric(r)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border ${
                      boardRubric === r
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {r === 'bseb-2m' ? 'BSEB 2M Short' : r === 'bseb-5m' ? 'BSEB 5M Long' : 'CBSE 2026–27 5M'}
                  </button>
                ))}
                <select
                  aria-label="Grading feedback language"
                  value={graderLang}
                  onChange={(e) => setGraderLang(e.target.value as 'Hinglish' | 'Hindi' | 'English')}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold"
                >
                  <option value="Hinglish">Hinglish</option>
                  <option value="Hindi">Hindi</option>
                  <option value="English">English</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                Board Question
              </label>
              <input
                type="text"
                value={subjectiveQuestion}
                onChange={(e) => setSubjectiveQuestion(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-sm font-semibold"
              />

              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                Your Answer (Text or Notebook Photo)
              </label>
              <textarea
                rows={4}
                value={studentAnswer}
                onChange={(e) => setStudentAnswer(e.target.value)}
                placeholder="Write your formula, steps, and final expression here — or snap a photo of your handwritten copy below..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
              />

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold inline-flex items-center gap-2"
                >
                  <Camera className="w-4 h-4 text-[#1D4ED8] dark:text-[#38BDF8]" />
                  <span>{answerPhoto ? 'Change Notebook Photo' : 'Capture / Upload Answer Photo'}</span>
                </button>

                <button
                  type="button"
                  disabled={gradingLoading || (!studentAnswer.trim() && !answerPhoto)}
                  onClick={() => void handleGradeAnswer()}
                  className="min-h-[44px] px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {gradingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Grade with Step-Marking Rubric</span>
                </button>
              </div>

              {answerPhoto && (
                <img
                  src={answerPhoto}
                  alt="Uploaded handwritten answer preview"
                  className="max-h-48 rounded-xl border border-slate-200 dark:border-slate-700 object-contain"
                />
              )}

              {gradeOutput && (
                <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 whitespace-pre-wrap text-sm text-[#0F172A] dark:text-slate-100 leading-relaxed">
                  {gradeOutput}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === TAB 3: 3-TIER CHAPTER BRIDGE + TOP 15 FLAGSHIP CHAPTERS + BSEB SUBJECT CODES === */}
        {activeTab === 'bridge' && (
          <div className="space-y-6">
            {/* Official BSEB 2027 Subject-Code Hub */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {BSEB_SUBJECT_CODE_HUB.map((item) => (
                <div
                  key={item.code}
                  className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-mono text-xs font-extrabold">
                      Code {item.code}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">{item.classLevel}</span>
                  </div>
                  <h3 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                    {item.name}
                  </h3>
                  <p className="text-xs font-semibold text-[#1D4ED8] dark:text-[#38BDF8]">
                    OMR: {item.totalObjective} Qs → Answer Any {item.maxEvaluated}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{item.shortQuestions}</p>
                  <ul className="pt-1 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {item.highYieldTopics.slice(0, 3).map((t) => (
                      <li key={t} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                        <span className="truncate">{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Top 15 High-Weightage Chapters — 3-Tier Bridge & PYQ Matrix */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                    Top 15 High-Weightage Chapters
                  </h2>
                  <select
                    aria-label="Filter subject"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold"
                  >
                    <option value="All">All (15)</option>
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Mathematics">Maths</option>
                    <option value="Biology">Biology</option>
                  </select>
                </div>

                <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                  {filteredChapters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        playClick();
                        setSelectedChapterId(ch.id);
                        setFlippedCardIdx(null);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-colors flex items-center justify-between gap-2 ${
                        activeChapter.id === ch.id
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-[#1D4ED8] text-[#1D4ED8] dark:text-[#38BDF8] font-bold'
                          : 'border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold">{ch.title}</p>
                        <p className="text-[11px] opacity-75">
                          {ch.subject} · {ch.pyqCount2019_2026} PYQs (2019–26)
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-extrabold shrink-0">
                        {ch.weightagePercent}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#38BDF8]">
                      {activeChapter.subject} {activeChapter.bsebCode ? `· BSEB Code ${activeChapter.bsebCode}` : ''} · 2019–2026 Weightage: {activeChapter.weightagePercent}%
                    </p>
                    <h2 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                      {activeChapter.title}
                    </h2>
                  </div>
                  <Link
                    to={`/materials?q=${encodeURIComponent(activeChapter.title)}`}
                    className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Open Notes &amp; DPP</span>
                  </Link>
                </div>

                {/* 3-Tier Bridge Tabs */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'board', label: '1. Board Core' },
                      { id: 'competency', label: '2. Exemplar / 50% Comp.' },
                      { id: 'pyq', label: '3. JEE / NEET PYQs' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        playClick();
                        setTierTab(t.id);
                      }}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors ${
                        tierTab === t.id
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                          : 'bg-slate-50 dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <ul className="space-y-2.5">
                  {(tierTab === 'board'
                    ? activeChapter.boardCoreSummary
                    : tierTab === 'competency'
                      ? activeChapter.competencyExemplar
                      : activeChapter.jeeNeetPyqHighlights
                  ).map((point) => (
                    <li
                      key={point}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 text-sm text-[#0F172A] dark:text-slate-100 flex items-start gap-2.5"
                    >
                      <GraduationCap className="w-4 h-4 text-[#1D4ED8] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>

                {/* 5-Min Formula Flashcards (Tap to Flip) */}
                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    5-Min SM-2 Formula Flashcards (Tap to Flip)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeChapter.flashcards.map((fc, idx) => {
                      const flipped = flippedCardIdx === idx;
                      return (
                        <button
                          key={fc.front}
                          type="button"
                          onClick={() => {
                            playClick();
                            setFlippedCardIdx(flipped ? null : idx);
                          }}
                          className={`min-h-[104px] p-4 rounded-xl border text-left transition-all ${
                            flipped
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                              : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                          }`}
                        >
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            {flipped ? 'Formula / Answer' : 'Prompt (Tap to Reveal)'}
                          </span>
                          <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                            {flipped ? fc.back : fc.front}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </ResponsiveContainer>
    </PageLayout>
  );
}
