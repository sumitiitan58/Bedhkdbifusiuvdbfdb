import type { BlueprintQuestionItem, DifficultyTier } from '../utils/chatHistoryLogic';
import type { BubbleFormulaItem } from '../utils/bubbleFormulaLogic';
import {
  parseAiArenaQuestions,
  parseAiBubbleFormulas,
  pickCurriculumTargetForAi,
} from '../utils/arenaAiQuestionParser';

const AI_MCQ_CACHE_KEY = 'prepskm_ai_arena_mcq_cache_v1';
const AI_BUBBLE_CACHE_KEY = 'prepskm_ai_bubble_cache_v1';

interface CachedMcqPool {
  signature: string;
  items: BlueprintQuestionItem[];
}

interface CachedBubblePool {
  signature: string;
  items: BubbleFormulaItem[];
}

function buildChapterSignature(selectedChapterIds: string[]): string {
  return [...selectedChapterIds].sort().join('|') || 'all';
}

function loadCachedMcqs(signature: string): BlueprintQuestionItem[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(AI_MCQ_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CachedMcqPool;
    if (parsed.signature !== signature || !Array.isArray(parsed.items)) return [];
    return parsed.items;
  } catch {
    return [];
  }
}

function saveCachedMcqs(signature: string, items: BlueprintQuestionItem[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      AI_MCQ_CACHE_KEY,
      JSON.stringify({ signature, items: items.slice(0, 24) })
    );
  } catch {
    // ignore storage quota errors
  }
}

function loadCachedBubbleFormulas(signature: string): BubbleFormulaItem[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(AI_BUBBLE_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CachedBubblePool;
    if (parsed.signature !== signature || !Array.isArray(parsed.items)) return [];
    return parsed.items;
  } catch {
    return [];
  }
}

function saveCachedBubbleFormulas(signature: string, items: BubbleFormulaItem[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      AI_BUBBLE_CACHE_KEY,
      JSON.stringify({ signature, items: items.slice(0, 24) })
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Generates fresh curriculum-locked MCQ questions via server-side AI (/api/ai/tutor-studio)
 * for 3D Empire Builder quizzes, Construction Speed-Ups, Boss Battles, and Palda War.
 */
export async function generateAiArenaQuestions(params: {
  selectedChapterIds: string[];
  difficulty?: DifficultyTier;
  subjectHint?: string;
  count?: number;
  seed?: number;
}): Promise<{ ok: boolean; items: BlueprintQuestionItem[]; provider?: string; error?: string }> {
  const signature = buildChapterSignature(params.selectedChapterIds);
  const target = pickCurriculumTargetForAi(
    params.selectedChapterIds,
    params.seed ?? Math.floor(Math.random() * 10)
  );
  const subjectName = params.subjectHint || target.subjectName;
  const chapterName = target.chapterName;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = loadCachedMcqs(signature);
    return {
      ok: cached.length > 0,
      items: cached,
      provider: cached.length > 0 ? 'offline-ai-cache' : undefined,
      error: 'Offline mode — using cached questions.',
    };
  }

  try {
    const response = await fetch('/api/ai/tutor-studio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'practice-questions',
        payload: {
          cohortLabel: 'JEE Main & NEET UG',
          subjectName,
          chapterName,
          difficulty: params.difficulty ?? 'Exam Level',
          count: Math.min(5, Math.max(3, params.count ?? 4)),
          focusNote:
            'Crisp, self-contained 1-2 line JEE/NEET game MCQ questions with unambiguous numeric or conceptual options.',
        },
      }),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      result?: { questions?: unknown[] };
      provider?: string;
      error?: string;
    };

    if (!response.ok || !data.ok || !data.result) {
      const cached = loadCachedMcqs(signature);
      return {
        ok: cached.length > 0,
        items: cached,
        provider: cached.length > 0 ? 'cached-ai' : undefined,
        error: data.error || 'AI service busy — using local bank.',
      };
    }

    const parsed = parseAiArenaQuestions(data.result.questions, {
      subjectName,
      chapterName,
      chapterId: target.chapterId,
      defaultDifficulty: params.difficulty ?? 'Moderate',
    });

    if (parsed.length > 0) {
      const merged = [...parsed, ...loadCachedMcqs(signature)].slice(0, 24);
      saveCachedMcqs(signature, merged);
    }

    return {
      ok: parsed.length > 0,
      items: parsed,
      provider: data.provider || 'preps-ai',
    };
  } catch (err) {
    const cached = loadCachedMcqs(signature);
    return {
      ok: cached.length > 0,
      items: cached,
      provider: cached.length > 0 ? 'cached-ai' : undefined,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Generates fresh AI-authored Bubble Formula Shooter rounds via server-side AI
 * (/api/ai/tutor-studio action: 'bubble-formulas'), cached locally for instant offline replay.
 */
export async function generateAiBubbleFormulas(params: {
  selectedChapterIds: string[];
  count?: number;
  seed?: number;
}): Promise<{ ok: boolean; items: BubbleFormulaItem[]; provider?: string; error?: string }> {
  const signature = buildChapterSignature(params.selectedChapterIds);
  const target = pickCurriculumTargetForAi(
    params.selectedChapterIds,
    params.seed ?? Math.floor(Math.random() * 10)
  );

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = loadCachedBubbleFormulas(signature);
    return {
      ok: cached.length > 0,
      items: cached,
      provider: cached.length > 0 ? 'offline-ai-cache' : undefined,
    };
  }

  try {
    const response = await fetch('/api/ai/tutor-studio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'bubble-formulas',
        payload: {
          cohortLabel: 'JEE Main & NEET UG',
          subjectName: target.subjectName,
          chapterName: target.chapterName,
          count: Math.min(8, Math.max(4, params.count ?? 5)),
        },
      }),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      result?: { formulas?: unknown[] };
      provider?: string;
      error?: string;
    };

    if (!response.ok || !data.ok || !data.result) {
      const cached = loadCachedBubbleFormulas(signature);
      return {
        ok: cached.length > 0,
        items: cached,
        provider: cached.length > 0 ? 'cached-ai' : undefined,
        error: data.error,
      };
    }

    const parsed = parseAiBubbleFormulas(data.result.formulas, {
      chapterId: target.chapterId,
      subject: target.subjectName,
      chapterName: target.chapterName,
    });

    if (parsed.length > 0) {
      const merged = [...parsed, ...loadCachedBubbleFormulas(signature)].slice(0, 24);
      saveCachedBubbleFormulas(signature, merged);
    }

    return {
      ok: parsed.length > 0,
      items: parsed,
      provider: data.provider || 'preps-ai',
    };
  } catch (err) {
    const cached = loadCachedBubbleFormulas(signature);
    return {
      ok: cached.length > 0,
      items: cached,
      provider: cached.length > 0 ? 'cached-ai' : undefined,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function getInitialCachedAiMcqs(selectedChapterIds: string[]): BlueprintQuestionItem[] {
  return loadCachedMcqs(buildChapterSignature(selectedChapterIds));
}

export function getInitialCachedAiBubbles(selectedChapterIds: string[]): BubbleFormulaItem[] {
  return loadCachedBubbleFormulas(buildChapterSignature(selectedChapterIds));
}
