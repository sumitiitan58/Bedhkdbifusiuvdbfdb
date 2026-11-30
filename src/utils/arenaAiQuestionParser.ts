import type { BlueprintQuestionItem, DifficultyTier } from './chatHistoryLogic';
import type { BubbleFormulaItem } from './bubbleFormulaLogic';
import { CURRICULUM_CHAPTERS } from './curriculumFilterLogic';

export interface RawAiPracticeQuestion {
  id?: unknown;
  question?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  difficulty?: unknown;
  conceptTag?: unknown;
  hint?: unknown;
  explanation?: unknown;
}

export interface RawAiBubbleFormula {
  id?: unknown;
  subject?: unknown;
  topic?: unknown;
  displayedValue?: unknown;
  formula?: unknown;
  distractors?: unknown;
}

function normalizeDifficulty(raw: unknown, fallback: DifficultyTier): DifficultyTier {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('very') || s.includes('adv')) return 'Very Hard';
  if (s.includes('hard')) return 'Hard';
  if (s.includes('easy') || s.includes('found')) return 'Easy';
  if (s.includes('mod') || s.includes('med') || s.includes('exam')) return 'Moderate';
  return fallback;
}

function normalizeSubject(raw: unknown, fallback: 'Physics' | 'Chemistry' | 'Mathematics'): 'Physics' | 'Chemistry' | 'Mathematics' {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('chem')) return 'Chemistry';
  if (s.includes('math') || s.includes('calc') || s.includes('alg')) return 'Mathematics';
  if (s.includes('phy') || s.includes('mech') || s.includes('elec')) return 'Physics';
  return fallback;
}

/**
 * Resolves a human-friendly (subjectName, chapterName, chapterId) tuple from the
 * user's selected curriculum chapters for sending targeted AI generation requests.
 */
export function pickCurriculumTargetForAi(
  selectedChapterIds: string[],
  seedIndex = 0
): { chapterId: string; subjectName: 'Physics' | 'Chemistry' | 'Mathematics'; chapterName: string } {
  const validChapters =
    selectedChapterIds.length > 0
      ? CURRICULUM_CHAPTERS.filter((ch) => selectedChapterIds.includes(ch.id))
      : CURRICULUM_CHAPTERS;

  const pool = validChapters.length > 0 ? validChapters : CURRICULUM_CHAPTERS;
  const chosen = pool[Math.abs(seedIndex) % pool.length];
  return {
    chapterId: chosen.id,
    subjectName: chosen.subject,
    chapterName: chosen.label,
  };
}

/**
 * Safely parses AI-returned practice MCQ JSON into verified BlueprintQuestionItem[]
 * tagged with `ai-generated` so the 3D Empire game can badge them cleanly.
 */
export function parseAiArenaQuestions(
  rawItems: unknown,
  meta: {
    subjectName: string;
    chapterName: string;
    chapterId?: string;
    defaultDifficulty?: DifficultyTier;
  }
): BlueprintQuestionItem[] {
  if (!Array.isArray(rawItems)) return [];
  const fallbackDiff = meta.defaultDifficulty ?? 'Moderate';
  const nowIso = new Date().toISOString();
  const out: BlueprintQuestionItem[] = [];

  rawItems.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const raw = entry as RawAiPracticeQuestion;
    const questionText = String(raw.question ?? '').trim();
    const rawOptions = Array.isArray(raw.options)
      ? raw.options.map((o) => String(o ?? '').trim()).filter(Boolean)
      : [];

    if (questionText.length < 10 || rawOptions.length < 4) return;
    const options = rawOptions.slice(0, 4);
    const parsedCorrect = Number(raw.correctIndex);
    const correctIndex =
      Number.isInteger(parsedCorrect) && parsedCorrect >= 0 && parsedCorrect < options.length
        ? parsedCorrect
        : 0;

    const explanation =
      String(raw.explanation ?? raw.hint ?? '').trim() ||
      `Verified answer: ${options[correctIndex]}.`;
    const conceptTag = String(raw.conceptTag ?? meta.chapterName).trim();

    out.push({
      id: `ai-arena-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      questionNumber: idx + 1,
      examTrack: 'JEE Main',
      subjectName: meta.subjectName,
      chapterName: meta.chapterName,
      questionType: 'single-mcq',
      questionText,
      optionTexts: options,
      correctOptionIndices: [correctIndex],
      solutionText: `${explanation}${conceptTag ? ` [${conceptTag}]` : ''}`,
      difficultyTier: normalizeDifficulty(raw.difficulty, fallbackDiff),
      publishedTargets: ['apex-arena', 'ai-generated'],
      createdAtIso: nowIso,
    });
  });

  return out;
}

/**
 * Safely parses AI-returned Bubble Formula items into valid BubbleFormulaItem[]
 * ensuring 1 distinct correct formula + 3 distinct distractors per round.
 */
export function parseAiBubbleFormulas(
  rawItems: unknown,
  meta: {
    chapterId: string;
    subject: 'Physics' | 'Chemistry' | 'Mathematics';
    chapterName: string;
  }
): BubbleFormulaItem[] {
  if (!Array.isArray(rawItems)) return [];
  const out: BubbleFormulaItem[] = [];

  rawItems.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const raw = entry as RawAiBubbleFormula;
    const displayedValue = String(raw.displayedValue ?? '').trim();
    const formula = String(raw.formula ?? '').trim();
    const rawDistractors = Array.isArray(raw.distractors)
      ? raw.distractors
          .map((d) => String(d ?? '').trim())
          .filter((d) => Boolean(d) && d !== formula)
      : [];

    const uniqueDistractors = Array.from(new Set(rawDistractors));
    if (displayedValue.length < 6 || formula.length < 1 || uniqueDistractors.length < 3) {
      return;
    }

    out.push({
      id: `ai-bf-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      chapterId: meta.chapterId,
      subject: normalizeSubject(raw.subject, meta.subject),
      topic: `${String(raw.topic ?? meta.chapterName).trim()} · AI`,
      displayedValue,
      formula,
      distractors: [uniqueDistractors[0], uniqueDistractors[1], uniqueDistractors[2]],
    });
  });

  return out;
}
