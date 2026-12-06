import { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  FlaskConical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { RichMathText } from '../math/KatexFormula';
import { compressQuestionImageForOcr } from '../../utils/imageCompress';
import { recordRealStudyActivity } from '../../utils/earnedStreak';
import { playClick, playSuccess } from '../../utils/soundEffects';

export interface OcrSolvedDoubt {
  id: string;
  questionText: string;
  extractedQuestion: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: string;
  diagramDescription?: string;
  givenData: string[];
  formulasUsed: string[];
  steps: string[];
  finalAnswer: string;
  examShortcut: string;
  examTipHinglish: string;
  commonTrap: string;
  commonMistake: string;
  provider?: string;
  savedAtIso: string;
}

const OCR_MISTAKES_KEY = 'prepskm_ocr_mistakes_v1';

async function saveOcrMistakeToNotebook(solution: OcrSolvedDoubt, uid?: string): Promise<void> {
  // 1. Always mirror locally for instant offline Mistake Notebook access & guests
  try {
    const raw = window.localStorage.getItem(OCR_MISTAKES_KEY);
    const prev: OcrSolvedDoubt[] = raw ? (JSON.parse(raw) as OcrSolvedDoubt[]) : [];
    const next = [solution, ...prev.filter((item) => item.id !== solution.id)].slice(0, 100);
    window.localStorage.setItem(OCR_MISTAKES_KEY, JSON.stringify(next));
  } catch {
    // ignore localStorage quota errors
  }

  // 2. Persist to Firestore users/{uid}/mistakes/{mistakeId} when authenticated
  if (uid) {
    try {
      await setDoc(doc(db, 'users', uid, 'mistakes', solution.id), {
        id: solution.id,
        source: 'ocr',
        subject: solution.subject.slice(0, 80),
        chapter: solution.chapter.slice(0, 140),
        topic: solution.topic.slice(0, 140),
        difficulty: solution.difficulty.slice(0, 40),
        questionText: solution.extractedQuestion.slice(0, 2000),
        finalAnswer: solution.finalAnswer.slice(0, 600),
        examTipHinglish: solution.examTipHinglish.slice(0, 600),
        commonMistake: solution.commonMistake.slice(0, 600),
        steps: solution.steps.slice(0, 12).map((s) => s.slice(0, 600)),
        formulasUsed: solution.formulasUsed.slice(0, 8).map((f) => f.slice(0, 300)),
        errorTag: 'Concept',
        createdAt: serverTimestamp(),
      });
    } catch {
      // Local mirror already persisted cleanly
    }
  }
}

interface VisionOcrSolverPanelProps {
  examTrack?: string;
  onSendToChat?: (prompt: string) => void;
}

export function VisionOcrSolverPanel({
  examTrack = 'JEE / NEET / Boards',
  onSendToChat,
}: VisionOcrSolverPanelProps) {
  const { firebaseUser } = useAuth();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressedBase64, setCompressedBase64] = useState<string>('');
  const [compressedMime, setCompressedMime] = useState<'image/webp' | 'image/jpeg'>('image/webp');
  const [sizeKb, setSizeKb] = useState<number>(0);
  const [extraPrompt, setExtraPrompt] = useState('');
  const [solving, setSolving] = useState(false);
  const [savingMistake, setSavingMistake] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OcrSolvedDoubt | null>(null);
  const [savedToMistakes, setSavedToMistakes] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setSavedToMistakes(false);
    try {
      const compressed = await compressQuestionImageForOcr(file);
      setPreviewUrl(compressed.previewDataUrl);
      setCompressedBase64(compressed.base64);
      setCompressedMime(compressed.mimeType);
      setSizeKb(compressed.sizeKb);
      playClick();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare image.');
    }
  };

  const handleSolve = async () => {
    if (!compressedBase64 || solving) return;
    setSolving(true);
    setError(null);
    setSavedToMistakes(false);
    try {
      const resp = await fetch('/api/preps-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'ocr-solve',
          imageBase64: compressedBase64,
          mimeType: compressedMime,
          examTrack,
          message:
            extraPrompt.trim() ||
            'Read this printed or handwritten question accurately and solve it step-by-step in simple Hinglish with KaTeX math.',
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        provider?: string;
        solution?: {
          subject?: string;
          chapter?: string;
          topic?: string;
          difficulty?: string;
          extractedQuestion?: string;
          questionText?: string;
          diagramDescription?: string;
          givenData?: string[];
          formulasUsed?: string[];
          steps?: string[];
          finalAnswer?: string;
          examTipHinglish?: string;
          examShortcut?: string;
          commonMistake?: string;
          commonTrap?: string;
        };
      };

      if (!resp.ok || !data.ok || !data.solution) {
        throw new Error(data.error || 'Preps AI Vision could not solve this photo right now.');
      }

      const extractedQuestion = String(
        data.solution.extractedQuestion || data.solution.questionText || 'Scanned Question'
      );
      const examTipHinglish = String(
        data.solution.examTipHinglish ||
          data.solution.examShortcut ||
          'Verify units and boundary values before marking.'
      );
      const commonMistake = String(
        data.solution.commonMistake ||
          data.solution.commonTrap ||
          'Watch sign conventions and SI unit conversions.'
      );

      const solved: OcrSolvedDoubt = {
        id: `ocr_${Date.now()}`,
        questionText: extractedQuestion,
        extractedQuestion,
        subject: String(data.solution.subject || 'Physics / Science'),
        chapter: String(data.solution.chapter || 'Concept Practice'),
        topic: String(data.solution.topic || data.solution.chapter || 'Core Concept'),
        difficulty: String(data.solution.difficulty || 'Moderate'),
        diagramDescription: data.solution.diagramDescription
          ? String(data.solution.diagramDescription)
          : undefined,
        givenData: Array.isArray(data.solution.givenData) ? data.solution.givenData.map(String) : [],
        formulasUsed: Array.isArray(data.solution.formulasUsed)
          ? data.solution.formulasUsed.map(String)
          : [],
        steps: Array.isArray(data.solution.steps) ? data.solution.steps.map(String) : [],
        finalAnswer: String(data.solution.finalAnswer || 'See final step above.'),
        examShortcut: examTipHinglish,
        examTipHinglish,
        commonTrap: commonMistake,
        commonMistake,
        provider: data.provider,
        savedAtIso: new Date().toISOString(),
      };
      setResult(solved);
      recordRealStudyActivity('dpp');
      playSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to solve question image right now.');
    } finally {
      setSolving(false);
    }
  };

  const handleSaveMistake = async () => {
    if (!result || savingMistake) return;
    setSavingMistake(true);
    try {
      await saveOcrMistakeToNotebook(result, firebaseUser?.uid);
      setSavedToMistakes(true);
      playSuccess();
    } finally {
      setSavingMistake(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#22D3EE]">
              PREPS AI VISION · HANDWRITTEN &amp; DIAGRAM OCR SOLVER
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white mt-0.5">
              Snap a Textbook, Diagram or Handwritten Doubt
            </h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
              Auto-compressed via HTML5 Canvas under 400KB WebP for 4G phones. Returns Given Data, Formulas, KaTeX Hinglish steps &amp; 1-click Mistake Notebook sync.
            </p>
          </div>
          {sizeKb > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-[#059669]/12 border border-[#059669]/30 font-mono text-[11px] font-bold text-[#059669] dark:text-emerald-400">
              {sizeKb} KB {compressedMime === 'image/webp' ? 'WebP' : 'JPEG'} Ready
            </span>
          )}
        </div>

        {/* Hidden Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Capture / Upload Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="min-h-[44px] px-4 py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Click Question Photo (Camera)
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="min-h-[44px] px-4 py-3 rounded-xl bg-white dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-[#0F172A] dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:border-[#1D4ED8] transition cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-[#1D4ED8] dark:text-[#22D3EE]" />
            Pick from Gallery / Screenshot
          </button>
        </div>

        {/* Image Preview & Solve Trigger */}
        {previewUrl && (
          <div className="space-y-3 pt-1">
            <div className="relative rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 p-2">
              <img
                src={previewUrl}
                alt="Question preview"
                className="max-h-64 mx-auto object-contain rounded-lg"
              />
              <button
                type="button"
                aria-label="Remove question photo"
                onClick={() => {
                  setPreviewUrl(null);
                  setCompressedBase64('');
                  setSizeKb(0);
                  setResult(null);
                }}
                className="absolute top-3 right-3 p-2 rounded-lg bg-slate-900/80 text-white hover:bg-rose-600 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={extraPrompt}
              onChange={(e) => setExtraPrompt(e.target.value)}
              placeholder="Optional hint (e.g., Solve Q4 only, or explain in Hindi / CBSE 3-mark steps)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 text-xs sm:text-sm text-[#0F172A] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
            />

            <button
              type="button"
              disabled={solving}
              onClick={() => void handleSolve()}
              className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition cursor-pointer"
            >
              {solving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Reading Image &amp; Solving Step-by-Step...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Solve with Preps AI Vision
                </>
              )}
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
      </div>

      {/* Solved Structured Output */}
      {result && (
        <div className="rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#22D3EE] font-mono text-[11px] font-bold">
                {result.subject}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 font-mono text-[11px] font-semibold">
                {result.chapter}
              </span>
              {result.topic && result.topic !== result.chapter && (
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-semibold">
                  {result.topic}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-mono text-[11px] font-bold">
                {result.difficulty}
              </span>
            </div>

            <button
              type="button"
              disabled={savedToMistakes || savingMistake}
              onClick={() => void handleSaveMistake()}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                savedToMistakes
                  ? 'bg-[#059669]/15 text-[#059669] dark:text-emerald-400 border border-[#059669]/30'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
              }`}
            >
              {savedToMistakes ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved to Mistake Notebook
                </>
              ) : savingMistake ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save to Mistake Notebook
                </>
              )}
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 space-y-2">
            <p className="font-mono text-[10px] font-bold uppercase text-[#64748B]">
              Extracted Question
            </p>
            <div className="text-sm font-semibold text-[#0F172A] dark:text-white leading-relaxed">
              <RichMathText text={result.extractedQuestion} />
            </div>
            {result.diagramDescription && (
              <p className="text-xs text-[#475569] dark:text-slate-400 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                <strong className="text-[#0F172A] dark:text-slate-200">Diagram Notes: </strong>
                {result.diagramDescription}
              </p>
            )}
          </div>

          {(result.givenData.length > 0 || result.formulasUsed.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.givenData.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 space-y-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase text-[#475569] dark:text-slate-400 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-[#1D4ED8]" /> Given Data
                  </p>
                  <ul className="space-y-1 text-xs text-[#0F172A] dark:text-slate-200">
                    {result.givenData.map((g, i) => (
                      <li key={i} className="leading-relaxed">
                        • <RichMathText text={g} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {result.formulasUsed.length > 0 && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 space-y-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase text-[#1D4ED8] dark:text-[#38BDF8] flex items-center gap-1">
                    <FlaskConical className="w-3 h-3" /> Formulas Used
                  </p>
                  <ul className="space-y-1 text-xs text-[#0F172A] dark:text-slate-100">
                    {result.formulasUsed.map((f, i) => (
                      <li key={i} className="leading-relaxed">
                        <RichMathText text={f} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#22D3EE]">
              Step-by-Step Solution (Hinglish + KaTeX)
            </p>
            <ol className="space-y-2">
              {result.steps.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-950/70 border border-[#E2E8F0] dark:border-slate-800 text-sm text-[#0F172A] dark:text-slate-100"
                >
                  <span className="w-6 h-6 rounded-lg bg-[#1D4ED8] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="flex-1 leading-relaxed">
                    <RichMathText text={step} />
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
              <p className="font-mono text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                Final Answer
              </p>
              <div className="text-sm font-bold text-[#0F172A] dark:text-white mt-1">
                <RichMathText text={result.finalAnswer} />
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60">
              <p className="font-mono text-[10px] font-bold uppercase text-[#1D4ED8] dark:text-[#38BDF8] flex items-center gap-1">
                <Zap className="w-3 h-3" /> Exam Tip (Hinglish)
              </p>
              <p className="text-xs text-[#0F172A] dark:text-slate-200 mt-1 leading-relaxed">
                {result.examTipHinglish}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
              <p className="font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Common Mistake
              </p>
              <p className="text-xs text-[#0F172A] dark:text-slate-200 mt-1 leading-relaxed">
                {result.commonMistake}
              </p>
            </div>
          </div>

          {onSendToChat && (
            <button
              type="button"
              onClick={() =>
                onSendToChat(
                  `Follow-up on my scanned question: "${result.extractedQuestion.slice(0, 220)}". Please give me 1 similar practice MCQ to test if I understood this concept.`
                )
              }
              className="text-xs font-bold text-[#1D4ED8] dark:text-[#22D3EE] hover:underline cursor-pointer"
            >
              Ask Preps AI for a similar practice question →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
