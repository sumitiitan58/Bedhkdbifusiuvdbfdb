import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Eye,
  Lightbulb,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import type { ChatVisionSolution } from '../../utils/chatHistoryLogic';
import { playSuccess } from '../../utils/soundEffects';

const OCR_MISTAKES_KEY = 'prepskm_ocr_mistakes_v1';

interface VisionSolutionCardProps {
  solution: ChatVisionSolution;
}

export function VisionSolutionCard({ solution }: VisionSolutionCardProps) {
  const [savedToMistakes, setSavedToMistakes] = useState(false);

  const handleSaveToMistakeNotebook = () => {
    try {
      const raw = window.localStorage.getItem(OCR_MISTAKES_KEY);
      const existing: Array<{
        id: string;
        questionText: string;
        subject: string;
        chapter: string;
        finalAnswer: string;
        steps: string[];
        savedAtIso: string;
      }> = raw ? JSON.parse(raw) : [];

      const entry = {
        id: `ocr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        questionText: solution.extractedQuestion,
        subject: solution.subject || 'Physics',
        chapter: solution.chapter || solution.topic || 'Visual Doubt',
        finalAnswer: solution.finalAnswer,
        steps: solution.steps,
        savedAtIso: new Date().toISOString(),
      };

      window.localStorage.setItem(
        OCR_MISTAKES_KEY,
        JSON.stringify([entry, ...existing].slice(0, 100))
      );
      setSavedToMistakes(true);
      playSuccess();
    } catch {
      // ignore storage quota errors
    }
  };

  return (
    <div
      data-testid="vision-solution-card"
      className="mt-3 space-y-3.5 rounded-xl border border-sky-500/25 bg-[#091120] p-4 text-slate-100"
    >
      {/* Metadata Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 text-sky-300">
            {solution.subject}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-200">
            {solution.chapter}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-300">
            {solution.difficulty}
          </span>
        </div>

        <button
          type="button"
          data-testid="save-vision-mistake-btn"
          disabled={savedToMistakes}
          onClick={handleSaveToMistakeNotebook}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
            savedToMistakes
              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
              : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
          }`}
        >
          {savedToMistakes ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved to Mistake Notebook
            </>
          ) : (
            <>
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save to Mistake Notebook
            </>
          )}
        </button>
      </div>

      {/* Extracted Question */}
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 inline-flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5" />
          Extracted Question &amp; Visual Data
        </p>
        <p className="text-sm font-medium text-white leading-relaxed">
          {solution.extractedQuestion}
        </p>
        {solution.diagramDescription && (
          <p className="text-xs text-slate-300 bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2 mt-1.5">
            <span className="font-semibold text-sky-300">Diagram / Figure Notes:</span>{' '}
            {solution.diagramDescription}
          </p>
        )}
      </div>

      {/* Given Data & Formulas */}
      {(solution.givenData.length > 0 || solution.formulasUsed.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {solution.givenData.length > 0 && (
            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Given Data
              </p>
              <ul className="space-y-0.5 text-xs text-slate-200 list-disc pl-4">
                {solution.givenData.map((g, idx) => (
                  <li key={`${g}-${idx}`}>{g}</li>
                ))}
              </ul>
            </div>
          )}
          {solution.formulasUsed.length > 0 && (
            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                Formulas Applied
              </p>
              <ul className="space-y-0.5 text-xs font-mono text-sky-200 list-disc pl-4">
                {solution.formulasUsed.map((f, idx) => (
                  <li key={`${f}-${idx}`}>{f}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Step-by-Step Solution */}
      {solution.steps.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 inline-flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5" />
            Step-by-Step Resolution
          </p>
          <ol className="space-y-2">
            {solution.steps.map((step, idx) => (
              <li
                key={`step-${idx}`}
                className="flex items-start gap-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80 px-3 py-2 text-xs sm:text-sm text-slate-100 leading-relaxed"
              >
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-sky-500/20 text-sky-300 font-mono text-[11px] font-bold shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="flex-1">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Final Answer */}
      <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/35 px-3.5 py-2.5 flex items-start gap-2">
        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm">
          <span className="font-bold text-emerald-300">Final Answer: </span>
          <span className="font-semibold text-white">{solution.finalAnswer}</span>
        </div>
      </div>

      {/* Common Mistake & Exam Tip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        {solution.examTipHinglish && (
          <div className="rounded-lg bg-blue-950/40 border border-blue-500/30 p-2.5 flex items-start gap-2">
            <Lightbulb className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sky-300 text-[11px]">Exam Shortcut Tip</p>
              <p className="text-slate-200 mt-0.5">{solution.examTipHinglish}</p>
            </div>
          </div>
        )}
        {solution.commonMistake && (
          <div className="rounded-lg bg-amber-950/35 border border-amber-500/30 p-2.5 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-300 text-[11px]">Common Mistake to Avoid</p>
              <p className="text-slate-200 mt-0.5">{solution.commonMistake}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
