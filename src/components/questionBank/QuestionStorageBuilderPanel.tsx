import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Database,
  Filter,
  Loader2,
  Play,
  RefreshCw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import {
  fetchStoredQuestionBanksAndQuestions,
  QUESTION_BANKS_UPDATED_EVENT,
} from '../../services/questionBankService';
import {
  filterStoredQuestions,
  pruneCascadeSelections,
  sampleBankQuestionsByType,
  type Difficulty,
  type QuestionType,
  type StoredBankQuestion,
  type StoredQuestionBankMeta,
} from '../../utils/questionBankBundle';
import { playClick, playSuccess } from '../../utils/soundEffects';

export interface QuestionStorageSessionPayload {
  title: string;
  mode: 'DPP' | 'MOCK';
  questions: StoredBankQuestion[];
  durationMinutes: number;
}

interface QuestionStorageBuilderPanelProps {
  mode: 'DPP' | 'MOCK';
  onLaunchSession: (payload: QuestionStorageSessionPayload) => void;
}

const ALL_DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];
const ALL_TYPES: Array<{ id: QuestionType; label: string; hint: string }> = [
  { id: 'SCQ', label: 'SCQ', hint: 'Single Choice (+4 / -1)' },
  { id: 'MCQ', label: 'MCQ', hint: 'Multi-Correct (+4 / -2 · Partial +1)' },
  { id: 'NUMERICAL', label: 'Numerical', hint: 'Integer / Decimal (+4 / -1)' },
  { id: 'AR', label: 'AR', hint: 'Assertion–Reason (+4 / -1)' },
];

export function QuestionStorageBuilderPanel({
  mode,
  onLaunchSession,
}: QuestionStorageBuilderPanelProps) {
  const [banks, setBanks] = useState<StoredQuestionBankMeta[]>([]);
  const [allQuestions, setAllQuestions] = useState<StoredBankQuestion[]>([]);
  const [usingStarterFallback, setUsingStarterFallback] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<Difficulty[]>([]);
  const [countsByType, setCountsByType] = useState<Record<QuestionType, number>>({
    SCQ: 2,
    MCQ: 1,
    NUMERICAL: 2,
    AR: 1,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPool = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchStoredQuestionBanksAndQuestions();
      setBanks(res.banks);
      setAllQuestions(res.questions);
      setUsingStarterFallback(res.usingStarterFallback);

      // Set smart initial counts capped to available pool when pool first loads
      const initialFiltered = filterStoredQuestions(res.questions, {
        targetMode: mode,
        subjects: [],
        chapters: [],
        topics: [],
        difficulties: [],
      });
      const avail: Record<QuestionType, number> = { SCQ: 0, MCQ: 0, NUMERICAL: 0, AR: 0 };
      initialFiltered.forEach((q) => {
        avail[q.type] += 1;
      });
      setCountsByType({
        SCQ: Math.min(mode === 'MOCK' ? 20 : 10, avail.SCQ),
        MCQ: Math.min(5, avail.MCQ),
        NUMERICAL: Math.min(5, avail.NUMERICAL),
        AR: Math.min(5, avail.AR),
      });
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    void loadPool();
    const handler = () => void loadPool();
    window.addEventListener(QUESTION_BANKS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(QUESTION_BANKS_UPDATED_EVENT, handler);
  }, [loadPool]);

  const modeQuestions = useMemo(
    () =>
      allQuestions.filter((q) => {
        const targets = Array.isArray(q.targets) && q.targets.length > 0 ? q.targets : ['STORAGE', 'DPP', 'MOCK'];
        return targets.includes(mode);
      }),
    [allQuestions, mode]
  );

  const availableSubjects = useMemo(
    () => Array.from(new Set(modeQuestions.map((q) => q.subject))).sort((a, b) => a.localeCompare(b)),
    [modeQuestions]
  );

  const cascadeState = useMemo(
    () =>
      pruneCascadeSelections({
        pool: modeQuestions,
        selectedSubjects,
        selectedChapters,
        selectedTopics,
      }),
    [modeQuestions, selectedChapters, selectedSubjects, selectedTopics]
  );

  const availableChapters = cascadeState.availableChapters;
  const availableTopics = cascadeState.availableTopics;
  const effectiveChapters = cascadeState.prunedChapters;
  const effectiveTopics = cascadeState.prunedTopics;

  const matchingPool = useMemo(
    () =>
      filterStoredQuestions(modeQuestions, {
        targetMode: mode,
        subjects: selectedSubjects,
        chapters: effectiveChapters,
        topics: effectiveTopics,
        difficulties: selectedDifficulties,
      }),
    [effectiveChapters, effectiveTopics, mode, modeQuestions, selectedDifficulties, selectedSubjects]
  );

  const availableByType = useMemo(() => {
    const map: Record<QuestionType, number> = { SCQ: 0, MCQ: 0, NUMERICAL: 0, AR: 0 };
    matchingPool.forEach((q) => {
      map[q.type] += 1;
    });
    return map;
  }, [matchingPool]);

  const handleToggleSubject = (sub: string) => {
    playClick();
    setErrorMsg(null);
    const nextSubjects = selectedSubjects.includes(sub)
      ? selectedSubjects.filter((item) => item !== sub)
      : [...selectedSubjects, sub];
    const nextCascade = pruneCascadeSelections({
      pool: modeQuestions,
      selectedSubjects: nextSubjects,
      selectedChapters,
      selectedTopics,
    });
    setSelectedSubjects(nextSubjects);
    setSelectedChapters(nextCascade.prunedChapters);
    setSelectedTopics(nextCascade.prunedTopics);
  };

  const handleToggleChapter = (chap: string) => {
    playClick();
    setErrorMsg(null);
    const nextChapters = selectedChapters.includes(chap)
      ? selectedChapters.filter((item) => item !== chap)
      : [...selectedChapters, chap];
    const nextCascade = pruneCascadeSelections({
      pool: modeQuestions,
      selectedSubjects,
      selectedChapters: nextChapters,
      selectedTopics,
    });
    setSelectedChapters(nextCascade.prunedChapters);
    setSelectedTopics(nextCascade.prunedTopics);
  };

  const handleClearChapters = () => {
    playClick();
    setErrorMsg(null);
    const nextCascade = pruneCascadeSelections({
      pool: modeQuestions,
      selectedSubjects,
      selectedChapters: [],
      selectedTopics,
    });
    setSelectedChapters([]);
    setSelectedTopics(nextCascade.prunedTopics);
  };

  const toggleItem = <T extends string>(list: T[], value: T, setter: (next: T[]) => void) => {
    playClick();
    setErrorMsg(null);
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const applyPatternPreset = (preset: 'jee-main' | 'jee-adv' | 'neet' | 'all-available') => {
    playClick();
    setErrorMsg(null);
    if (preset === 'jee-main') {
      setCountsByType({
        SCQ: Math.min(20, availableByType.SCQ),
        MCQ: 0,
        NUMERICAL: Math.min(5, availableByType.NUMERICAL),
        AR: 0,
      });
    } else if (preset === 'jee-adv') {
      setCountsByType({
        SCQ: Math.min(6, availableByType.SCQ),
        MCQ: Math.min(6, availableByType.MCQ),
        NUMERICAL: Math.min(6, availableByType.NUMERICAL),
        AR: 0,
      });
    } else if (preset === 'neet') {
      setCountsByType({
        SCQ: Math.min(40, availableByType.SCQ),
        MCQ: 0,
        NUMERICAL: 0,
        AR: Math.min(5, availableByType.AR),
      });
    } else {
      setCountsByType({
        SCQ: availableByType.SCQ,
        MCQ: availableByType.MCQ,
        NUMERICAL: availableByType.NUMERICAL,
        AR: availableByType.AR,
      });
    }
  };

  const totalRequested =
    Math.min(countsByType.SCQ, availableByType.SCQ) +
    Math.min(countsByType.MCQ, availableByType.MCQ) +
    Math.min(countsByType.NUMERICAL, availableByType.NUMERICAL) +
    Math.min(countsByType.AR, availableByType.AR);

  const handleLaunch = () => {
    setErrorMsg(null);
    const effectiveCounts: Record<QuestionType, number> = {
      SCQ: Math.min(Math.max(0, countsByType.SCQ), availableByType.SCQ),
      MCQ: Math.min(Math.max(0, countsByType.MCQ), availableByType.MCQ),
      NUMERICAL: Math.min(Math.max(0, countsByType.NUMERICAL), availableByType.NUMERICAL),
      AR: Math.min(Math.max(0, countsByType.AR), availableByType.AR),
    };

    const result = sampleBankQuestionsByType(modeQuestions, {
      targetMode: mode,
      subjects: selectedSubjects,
      chapters: effectiveChapters,
      topics: effectiveTopics,
      difficulties: selectedDifficulties,
      countsByType: effectiveCounts,
    });

    if (result.sampled.length === 0) {
      setErrorMsg('Select at least 1 available question count (or relax your Subject/Chapter/Difficulty filters).');
      return;
    }

    playSuccess();
    const subjectLabel =
      selectedSubjects.length === 1
        ? selectedSubjects[0]
        : selectedSubjects.length > 1
          ? `${selectedSubjects.length} Subjects`
          : 'Multi-Subject';
    const chapterLabel =
      effectiveChapters.length === 1
        ? ` — ${effectiveChapters[0]}`
        : effectiveChapters.length > 1
          ? ` (${effectiveChapters.length} Chapters)`
          : '';

    const durationMinutes =
      mode === 'MOCK'
        ? Math.max(15, Math.round(result.sampled.length * 2.4))
        : Math.max(10, Math.round(result.sampled.length * 2));

    onLaunchSession({
      title: `${subjectLabel}${chapterLabel} ${mode === 'DPP' ? 'Custom DPP' : 'CBT Mock'} (${result.sampled.length}Q)`,
      mode,
      questions: result.sampled,
      durationMinutes,
    });
  };

  return (
    <ReusableCard className="space-y-5 border-indigo-200/80 dark:border-indigo-500/30" data-testid={`qbank-storage-builder-${mode.toLowerCase()}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Database className="w-3.5 h-3.5" />
            Build from Question Storage · Universal Bundle v2.0
          </div>
          <h2 className="font-display text-xl font-extrabold text-[#0F214D] dark:text-white mt-0.5">
            {mode === 'DPP'
              ? 'Build Custom DPP from Question Storage'
              : 'Build NTA CBT Mock from Question Storage'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            Filter imported question bundles by Subject, Chapter, Topic, Difficulty, and Question Type (SCQ, MCQ, Numerical, AR) with non-repeating random sampling and side-by-side solutions.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loading && usingStarterFallback && (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              Starter Showcase Bank ({modeQuestions.length}Q)
            </span>
          )}
          {!loading && !usingStarterFallback && (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              {banks.length} Cloud {banks.length === 1 ? 'Bank' : 'Banks'} · {modeQuestions.length}Q
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadPool()}
            aria-label="Refresh Question Storage"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading Question Storage pool...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Multi-Select Filters: Subject, Chapter, Topic, Difficulty */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Subjects */}
            <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5" />
                  Subjects {selectedSubjects.length > 0 ? `(${selectedSubjects.length})` : '(All)'}
                </span>
                {selectedSubjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjects([]);
                      setSelectedChapters([]);
                      setSelectedTopics([]);
                    }}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5" data-testid={`qbank-subjects-${mode.toLowerCase()}`}>
                {availableSubjects.map((sub) => {
                  const active = selectedSubjects.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => handleToggleSubject(sub)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty */}
            <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Difficulty {selectedDifficulties.length > 0 ? `(${selectedDifficulties.length})` : '(All)'}
                </span>
                {selectedDifficulties.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDifficulties([])}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_DIFFICULTIES.map((diff) => {
                  const active = selectedDifficulties.includes(diff);
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => toggleItem(selectedDifficulties, diff, setSelectedDifficulties)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chapters */}
            <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Chapters {effectiveChapters.length > 0 ? `(${effectiveChapters.length})` : `(All ${availableChapters.length})`}
                </span>
                {effectiveChapters.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearChapters}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1" data-testid={`qbank-chapters-${mode.toLowerCase()}`}>
                {availableChapters.map((chap) => {
                  const active = effectiveChapters.includes(chap);
                  return (
                    <button
                      key={chap}
                      type="button"
                      onClick={() => handleToggleChapter(chap)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-500'
                      }`}
                    >
                      {chap}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Topics (Dynamically cascaded from selected Subjects & Chapters) */}
            <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Topics {effectiveTopics.length > 0 ? `(${effectiveTopics.length})` : `(All ${availableTopics.length})`}
                </span>
                {effectiveTopics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTopics([])}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1" data-testid={`qbank-topics-${mode.toLowerCase()}`}>
                {availableTopics.map((topic) => {
                  const active = effectiveTopics.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleItem(effectiveTopics, topic, setSelectedTopics)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-500'
                      }`}
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Question Count Per Type + Pattern Presets */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Shuffle className="w-3.5 h-3.5 text-indigo-500" />
                Question Count per Type (Non-Repeating Random Sample)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPatternPreset('jee-main')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                >
                  JEE Main (20 SCQ + 5 NUM)
                </button>
                <button
                  type="button"
                  onClick={() => applyPatternPreset('jee-adv')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                >
                  JEE Adv (SCQ + MCQ + NUM)
                </button>
                <button
                  type="button"
                  onClick={() => applyPatternPreset('neet')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                >
                  NEET (SCQ + AR)
                </button>
                <button
                  type="button"
                  onClick={() => applyPatternPreset('all-available')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25"
                >
                  <Sparkles className="w-3 h-3 inline mr-1" />
                  All Matching ({matchingPool.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {ALL_TYPES.map((t) => {
                const avail = availableByType[t.id];
                const val = Math.min(countsByType[t.id], avail);
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor={`qcount-${mode}-${t.id}`}
                        className="text-xs font-extrabold text-[#0F214D] dark:text-white"
                      >
                        {t.label}
                      </label>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Avail: {avail}
                      </span>
                    </div>
                    <input
                      id={`qcount-${mode}-${t.id}`}
                      type="number"
                      min={0}
                      max={avail}
                      value={val}
                      onChange={(e) => {
                        const parsed = Math.max(0, Math.min(avail, Number(e.target.value) || 0));
                        setCountsByType((prev) => ({ ...prev, [t.id]: parsed }));
                        setErrorMsg(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-sm font-bold text-[#0F214D] dark:text-white"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">{t.hint}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          {/* Launch Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Matching pool: <strong className="text-[#0F214D] dark:text-white">{matchingPool.length} questions</strong> · Ready to sample{' '}
              <strong className="text-indigo-600 dark:text-indigo-400">{totalRequested} non-repeating questions</strong>
            </p>
            <ReusableButton
              size="sm"
              onClick={handleLaunch}
              disabled={totalRequested === 0}
              data-testid={`qbank-launch-btn-${mode.toLowerCase()}`}
            >
              <Play className="w-4 h-4" />
              {mode === 'DPP'
                ? `Launch Question Storage DPP (${totalRequested}Q)`
                : `Launch Question Storage CBT Mock (${totalRequested}Q)`}
            </ReusableButton>
          </div>
        </div>
      )}
    </ReusableCard>
  );
}
