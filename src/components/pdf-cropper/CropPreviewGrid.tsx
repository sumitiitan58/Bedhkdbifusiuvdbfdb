import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crop,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CropMode,
  CroppedQuestionCard,
  DifficultyLevel,
  DocumentMetadata,
} from './types';

export type CardFilterKey = 'all' | 'EASY' | 'MEDIUM' | 'HARD' | 'flagged';

export interface CropPreviewGridProps {
  cards: CroppedQuestionCard[];
  docMeta: DocumentMetadata;
  cropMode: CropMode;
  globalSplitRatio: number;
  isReCroppingAll: boolean;
  isInferringMeta: boolean;
  onChangeCropMode: (mode: CropMode) => void;
  onChangeGlobalSplitRatio: (ratio: number) => void;
  onApplySplitAndModeToAll: () => void;
  onBulkUpdateMeta: (patch: { chapter: string; subject: string; exam: string }) => void;
  onInferMetadataWithAi: () => void;
  onUpdateCard: (uid: string, patch: Partial<CroppedQuestionCard>) => void;
  onDeleteCard: (uid: string) => void;
  onOpenReCrop: (card: CroppedQuestionCard) => void;
}

const CROP_MODE_TABS: Array<{ id: CropMode; label: string; desc: string }> = [
  { id: 'question-only', label: 'Question + Options Only', desc: 'Left panel (~52%) for CBT/DPP' },
  { id: 'solution-only', label: 'Solution Only', desc: 'Right Answer & Core Concept panel' },
  { id: 'both', label: 'Both Separately', desc: 'Q001_q + Q001_sol images' },
  { id: 'full-card', label: 'Full Card', desc: 'Entire question + solution card' },
];

const DIFFICULTY_STYLES: Record<DifficultyLevel, string> = {
  EASY: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  MEDIUM: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  HARD: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

export function CropPreviewGrid({
  cards,
  docMeta,
  cropMode,
  globalSplitRatio,
  isReCroppingAll,
  isInferringMeta,
  onChangeCropMode,
  onChangeGlobalSplitRatio,
  onApplySplitAndModeToAll,
  onBulkUpdateMeta,
  onInferMetadataWithAi,
  onUpdateCard,
  onDeleteCard,
  onOpenReCrop,
}: CropPreviewGridProps) {
  const [filter, setFilter] = useState<CardFilterKey>('all');
  const [search, setSearch] = useState('');
  const [bulkChapter, setBulkChapter] = useState(docMeta.chapter);
  const [bulkSubject, setBulkSubject] = useState(docMeta.subject);
  const [bulkExam, setBulkExam] = useState(docMeta.exam);
  const [bulkAppliedFlash, setBulkAppliedFlash] = useState(false);

  // Sync bulk inputs when docMeta updates from a fresh PDF extraction
  const [lastSyncedMetaKey, setLastSyncedMetaKey] = useState(
    `${docMeta.chapter}|${docMeta.subject}|${docMeta.exam}`
  );
  const currentMetaKey = `${docMeta.chapter}|${docMeta.subject}|${docMeta.exam}`;
  if (currentMetaKey !== lastSyncedMetaKey) {
    setLastSyncedMetaKey(currentMetaKey);
    setBulkChapter(docMeta.chapter);
    setBulkSubject(docMeta.subject);
    setBulkExam(docMeta.exam);
  }

  const counts = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    let flagged = 0;
    for (const c of cards) {
      if (c.difficulty === 'EASY') easy++;
      else if (c.difficulty === 'HARD') hard++;
      else medium++;
      if (c.flagged) flagged++;
    }
    return { all: cards.length, EASY: easy, MEDIUM: medium, HARD: hard, flagged };
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter === 'flagged' && !c.flagged) return false;
      if ((filter === 'EASY' || filter === 'MEDIUM' || filter === 'HARD') && c.difficulty !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.topic.toLowerCase().includes(q) ||
        c.chapter.toLowerCase().includes(q) ||
        c.answer.toLowerCase().includes(q)
      );
    });
  }, [cards, filter, search]);

  const handleApplyBulk = () => {
    onBulkUpdateMeta({
      chapter: bulkChapter.trim() || 'Untitled Chapter',
      subject: bulkSubject.trim() || 'Physics',
      exam: bulkExam.trim() || 'JEE Main 2027',
    });
    setBulkAppliedFlash(true);
    setTimeout(() => setBulkAppliedFlash(false), 1800);
  };

  return (
    <section
      aria-label="Step 3: Crop Mode and Live Grid Preview"
      className="space-y-5"
    >
      {/* Crop Mode + Split Ratio Controls */}
      <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              Step 3 · Crop Mode, Split Divider &amp; Global Bulk Edit
            </p>
            <h2 className="text-lg font-semibold text-white mt-0.5">
              Live Cropped Preview ({cards.length}{' '}
              {cards.length === 1 ? 'Question' : 'Questions'})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {cropMode !== 'full-card' && (
              <div className="flex items-center gap-2.5 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5">
                <label
                  htmlFor="split-ratio-slider"
                  className="text-xs text-zinc-400 whitespace-nowrap"
                >
                  Split Line:
                </label>
                <input
                  id="split-ratio-slider"
                  type="range"
                  min={35}
                  max={68}
                  step={1}
                  value={Math.round(globalSplitRatio * 100)}
                  onChange={(e) => onChangeGlobalSplitRatio(Number(e.target.value) / 100)}
                  className="w-24 accent-indigo-500 cursor-pointer"
                />
                <span className="text-xs font-mono tabular-nums text-white w-9 text-right">
                  {Math.round(globalSplitRatio * 100)}%
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={cards.length === 0 || isReCroppingAll}
              onClick={onApplySplitAndModeToAll}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReCroppingAll ? 'animate-spin' : ''}`} />
              {isReCroppingAll ? 'Re-cropping...' : 'Re-crop All with Mode'}
            </button>
          </div>
        </div>

        {/* 4 Crop Mode Segmented Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {CROP_MODE_TABS.map((tab) => {
            const active = cropMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeCropMode(tab.id)}
                data-testid={`crop-mode-${tab.id}`}
                className={`min-h-[52px] text-left rounded-lg px-3.5 py-2.5 border transition-colors ${
                  active
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-zinc-950/80 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                }`}
              >
                <div className="text-xs font-semibold whitespace-nowrap truncate">{tab.label}</div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">{tab.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Global Bulk Edit Bar */}
        <div className="pt-3 border-t border-zinc-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-4 space-y-1">
            <label htmlFor="bulk-chapter-input" className="text-[11px] font-medium text-zinc-400">
              Global Chapter Name
            </label>
            <input
              id="bulk-chapter-input"
              type="text"
              value={bulkChapter}
              onChange={(e) => setBulkChapter(e.target.value)}
              placeholder="e.g. Basic Maths & Vectors"
              className="w-full min-h-[42px] rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label htmlFor="bulk-subject-input" className="text-[11px] font-medium text-zinc-400">
              Subject
            </label>
            <input
              id="bulk-subject-input"
              type="text"
              value={bulkSubject}
              onChange={(e) => setBulkSubject(e.target.value)}
              placeholder="Physics"
              className="w-full min-h-[42px] rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label htmlFor="bulk-exam-input" className="text-[11px] font-medium text-zinc-400">
              Exam / Class Tag
            </label>
            <input
              id="bulk-exam-input"
              type="text"
              value={bulkExam}
              onChange={(e) => setBulkExam(e.target.value)}
              placeholder="JEE Main 2027"
              className="w-full min-h-[42px] rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="lg:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleApplyBulk}
              disabled={cards.length === 0}
              data-testid="apply-bulk-meta-btn"
              className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              {bulkAppliedFlash ? 'Applied to All' : `Apply to All (${cards.length})`}
            </button>
            <button
              type="button"
              onClick={onInferMetadataWithAi}
              disabled={cards.length === 0 || isInferringMeta}
              title="Use Preps AI to infer Chapter, Subject & Exam from the first 10 questions"
              className="min-h-[42px] px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-indigo-300 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isInferringMeta ? 'animate-pulse' : ''}`} />
              AI Meta
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#18181b] border border-zinc-800 rounded-lg">
          {(
            [
              { key: 'all', label: 'All', count: counts.all },
              { key: 'EASY', label: 'Easy', count: counts.EASY },
              { key: 'MEDIUM', label: 'Medium', count: counts.MEDIUM },
              { key: 'HARD', label: 'Hard', count: counts.HARD },
              { key: 'flagged', label: 'Flagged', count: counts.flagged },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              data-testid={`filter-${item.key}`}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                filter === item.key
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                {item.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Q001, topic, answer..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg bg-[#18181b] border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Empty State or Cards Grid */}
      {cards.length === 0 ? (
        <div className="bg-[#18181b] border border-zinc-800 rounded-xl px-6 py-14 text-center">
          <Crop className="w-8 h-8 text-zinc-500 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-white">No Cropped Questions Yet</h3>
          <p className="text-sm text-zinc-400 max-w-md mx-auto mt-1.5">
            Upload a question-bank PDF above and click <strong className="text-zinc-200">Extract &amp; Crop Questions</strong>. Detected cards will appear here with instant inline editing and touch-friendly re-cropping.
          </p>
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="bg-[#18181b] border border-zinc-800 rounded-xl px-6 py-10 text-center">
          <p className="text-sm text-zinc-400">
            No questions match the current filter or search query.
          </p>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
          data-testid="cropped-cards-grid"
        >
          {filteredCards.map((card) => {
            const showBoth = cropMode === 'both';
            const primarySrc =
              cropMode === 'solution-only'
                ? card.solutionUrl || card.fullCardUrl
                : cropMode === 'full-card'
                  ? card.fullCardUrl || card.questionUrl
                  : card.questionUrl || card.fullCardUrl;

            return (
              <article
                key={card.uid}
                data-testid={`question-card-${card.id}`}
                className={`bg-[#18181b] border rounded-xl overflow-hidden flex flex-col ${
                  card.flagged ? 'border-amber-500/50' : 'border-zinc-800'
                }`}
              >
                {/* Card Header */}
                <div className="px-4 py-3 border-b border-zinc-800/90 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      aria-label={`Question ID for ${card.id}`}
                      type="text"
                      value={card.id}
                      onChange={(e) => onUpdateCard(card.uid, { id: e.target.value })}
                      className="w-20 bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs font-mono font-semibold text-white tabular-nums focus:outline-none focus:border-indigo-500"
                    />
                    <span className="text-xs text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                      Pg {card.pageNumber}
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="text-xs text-zinc-400 truncate">
                      {card.detectionSource === 'ai-vision'
                        ? 'AI Vision'
                        : card.detectionSource === 'manual'
                          ? 'Manual'
                          : 'Vector'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenReCrop(card)}
                      data-testid={`recrop-btn-${card.id}`}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Crop className="w-3.5 h-3.5 text-indigo-400" />
                      Re-crop
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.uid)}
                      aria-label={`Delete ${card.id}`}
                      data-testid={`delete-btn-${card.id}`}
                      className="min-h-[36px] w-9 rounded-lg bg-zinc-900 hover:bg-red-500/20 border border-zinc-800 hover:border-red-500/40 text-zinc-400 hover:text-red-300 inline-flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Cropped Image Preview(s) */}
                <div className="p-3 bg-zinc-950/90 flex-1 flex flex-col gap-2.5 justify-center">
                  {showBoth ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-zinc-400">
                          Question ({card.id}_q)
                        </div>
                        <div className="rounded-lg bg-white border border-zinc-800 overflow-hidden aspect-[4/3] flex items-center justify-center p-1">
                          {card.questionUrl ? (
                            <img
                              src={card.questionUrl}
                              alt={`${card.id} cropped question`}
                              className="max-w-full max-h-full object-contain"
                            />
                          ) : (
                            <span className="text-[11px] text-zinc-500">Not cropped</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-zinc-400">
                          Solution ({card.id}_sol)
                        </div>
                        <div className="rounded-lg bg-white border border-zinc-800 overflow-hidden aspect-[4/3] flex items-center justify-center p-1">
                          {card.solutionUrl ? (
                            <img
                              src={card.solutionUrl}
                              alt={`${card.id} cropped solution`}
                              className="max-w-full max-h-full object-contain"
                            />
                          ) : (
                            <span className="text-[11px] text-zinc-500">Not cropped</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-white border border-zinc-800 overflow-hidden min-h-[160px] max-h-[260px] flex items-center justify-center p-1.5">
                      {primarySrc ? (
                        <img
                          src={primarySrc}
                          alt={`${card.id} cropped preview`}
                          className="max-w-full max-h-[248px] object-contain"
                        />
                      ) : (
                        <span className="text-xs text-zinc-500">Click Re-crop to generate image</span>
                      )}
                    </div>
                  )}

                  {card.flagged && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-md px-2.5 py-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {card.flagReason || 'Verify bounding box or answer key'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Inline Editable Metadata Fields */}
                <div className="p-3.5 border-t border-zinc-800/90 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-400 block">Chapter</label>
                      <input
                        type="text"
                        value={card.chapter}
                        onChange={(e) => onUpdateCard(card.uid, { chapter: e.target.value })}
                        className="w-full min-h-[34px] rounded-md bg-zinc-950 border border-zinc-800 px-2 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-400 block">Topic</label>
                      <input
                        type="text"
                        value={card.topic}
                        onChange={(e) => onUpdateCard(card.uid, { topic: e.target.value })}
                        className="w-full min-h-[34px] rounded-md bg-zinc-950 border border-zinc-800 px-2 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {/* Difficulty Toggle Selector */}
                    <select
                      aria-label={`Difficulty for ${card.id}`}
                      value={card.difficulty}
                      onChange={(e) =>
                        onUpdateCard(card.uid, {
                          difficulty: e.target.value as DifficultyLevel,
                        })
                      }
                      className={`min-h-[36px] rounded-md border px-2.5 text-xs font-semibold focus:outline-none ${DIFFICULTY_STYLES[card.difficulty]}`}
                    >
                      <option value="EASY" className="bg-zinc-950 text-emerald-300">EASY</option>
                      <option value="MEDIUM" className="bg-zinc-950 text-indigo-300">MEDIUM</option>
                      <option value="HARD" className="bg-zinc-950 text-amber-300">HARD</option>
                    </select>

                    {/* Answer Key Quick Buttons + Numerical Input */}
                    <div className="flex items-center gap-1">
                      {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            onUpdateCard(card.uid, {
                              answer: opt,
                              flagged: false,
                              flagReason: undefined,
                            })
                          }
                          className={`min-h-[36px] w-8 rounded-md text-xs font-mono font-semibold border transition-colors ${
                            card.answer.toUpperCase() === opt
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                      <input
                        aria-label={`Custom answer for ${card.id}`}
                        type="text"
                        value={card.answer}
                        onChange={(e) =>
                          onUpdateCard(card.uid, {
                            answer: e.target.value.toUpperCase(),
                            flagged: e.target.value.trim().length === 0,
                          })
                        }
                        placeholder="Key"
                        className="w-12 min-h-[36px] rounded-md bg-zinc-950 border border-zinc-800 px-1.5 text-center text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
