export type QuestionType = 'SCQ' | 'MCQ' | 'NUMERICAL' | 'AR';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type TargetMode = 'STORAGE' | 'DPP' | 'MOCK';

export interface QuestionMarksRule {
  correct: number;
  wrong: number;
  partial?: number;
}

export interface BundleQuestion {
  id: string;
  chapter?: string; // optional per-question chapter for multi-chapter bundles
  type?: QuestionType; // default: 'SCQ'
  topic: string;
  difficulty: Difficulty;
  answer: string | string[]; // 'A'|'B'|'C'|'D' for SCQ/AR, string[] for MCQ, numeric string for NUMERICAL
  answerRange?: { min: number; max: number }; // optional tolerance for NUMERICAL
  marks?: QuestionMarksRule; // default: { correct: 4, wrong: -1 } (or +4/-2/partial:+1 for MCQ)
  questionImage: string; // e.g. 'images/Q0001_q.webp'
  solutionImage: string; // e.g. 'images/Q0001_sol.webp'
}

export interface QuestionBankBundle {
  schemaVersion?: string;
  chapter?: string; // optional when multi-chapter bundle uses chapters[] or per-question q.chapter
  chapters?: string[]; // optional explicit list of chapters in a multi-chapter bundle
  subject: string;
  exam: string;
  targets?: TargetMode[]; // default: ['STORAGE', 'DPP', 'MOCK']
  totalQuestions: number;
  questions: BundleQuestion[];
}

export interface NormalizedBundleQuestion {
  id: string;
  chapter: string;
  type: QuestionType;
  topic: string;
  difficulty: Difficulty;
  answer: string | string[];
  answerRange?: { min: number; max: number };
  marks: QuestionMarksRule;
  questionImage: string;
  solutionImage: string;
}

export interface NormalizedQuestionBankBundle {
  schemaVersion: string;
  wasLegacyV1: boolean;
  chapter: string;
  chapters: string[];
  subject: string;
  exam: string;
  targets: TargetMode[];
  totalQuestions: number;
  questions: NormalizedBundleQuestion[];
}

export interface StoredQuestionBankMeta {
  bankId: string;
  schemaVersion: string;
  subject: string;
  subjectSlug: string;
  chapter: string;
  chapters?: string[];
  chapterSlug: string;
  exam: string;
  targets: TargetMode[];
  totalQuestions: number;
  typeCounts: Record<QuestionType, number>;
  difficultyCounts: Record<Difficulty, number>;
  topics: string[];
  createdAt: string;
  uploadedBy?: string;
  isSample?: boolean;
}

export interface StoredBankQuestion {
  id: string;
  bankId: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: Difficulty;
  type: QuestionType;
  answer: string | string[];
  answerRange?: { min: number; max: number };
  marks: QuestionMarksRule;
  questionUrl: string;
  solutionUrl: string;
  targets: TargetMode[];
  createdAt: string;
  exam?: string;
}

export interface BundleSummary {
  schemaVersion: string;
  wasLegacyV1: boolean;
  subject: string;
  chapter: string;
  chapters: string[];
  exam: string;
  targets: TargetMode[];
  totalQuestions: number;
  typeCounts: Record<QuestionType, number>;
  difficultyCounts: Record<Difficulty, number>;
  topics: string[];
}

export interface BundleValidationResult {
  ok: boolean;
  bundle?: NormalizedQuestionBankBundle;
  summary?: BundleSummary;
  errors: string[];
  warnings: string[];
  resolvedImagePaths?: Map<string, string>;
}

export interface QuestionFilterCriteria {
  targetMode: TargetMode;
  subjects: string[];
  chapters: string[];
  topics: string[];
  difficulties: Difficulty[];
  countsByType: Record<QuestionType, number>;
}

export type BankUserResponse = string | string[] | null;

export interface QuestionEvaluation {
  questionId: string;
  status: 'correct' | 'partial' | 'wrong' | 'unanswered';
  marksAwarded: number;
  maxMarks: number;
  userAnswer: BankUserResponse;
  correctAnswer: string | string[];
}

export interface BankSessionEvaluation {
  totalScore: number;
  maxScore: number;
  correctCount: number;
  partialCount: number;
  wrongCount: number;
  unansweredCount: number;
  accuracyPercent: number;
  byQuestion: Record<string, QuestionEvaluation>;
  byType: Record<QuestionType, { total: number; correct: number; partial: number; wrong: number; score: number }>;
  byDifficulty: Record<Difficulty, { total: number; correct: number; partial: number; wrong: number; score: number }>;
}

const VALID_TYPES = new Set<QuestionType>(['SCQ', 'MCQ', 'NUMERICAL', 'AR']);
const VALID_DIFFICULTIES = new Set<Difficulty>(['EASY', 'MEDIUM', 'HARD']);
const VALID_TARGETS = new Set<TargetMode>(['STORAGE', 'DPP', 'MOCK']);
const VALID_OPTIONS = new Set(['A', 'B', 'C', 'D']);

export function slugifyBankSegment(value: string): string {
  return (value ?? '')
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'general';
}

export function buildBankStorageImagePath(params: {
  subject: string;
  chapter: string;
  questionId: string;
  kind: 'q' | 'sol';
  extension?: string;
}): string {
  const subjectSlug = slugifyBankSegment(params.subject);
  const chapterSlug = slugifyBankSegment(params.chapter);
  const safeId = (params.questionId || 'Q0001').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const ext = (params.extension || 'webp').replace(/^\./, '').toLowerCase();
  return `banks/${subjectSlug}/${chapterSlug}/${safeId}_${params.kind}.${ext}`;
}

export function getDefaultMarksForType(type: QuestionType): QuestionMarksRule {
  if (type === 'MCQ') {
    return { correct: 4, wrong: -2, partial: 1 };
  }
  return { correct: 4, wrong: -1 };
}

function normalizeZipPath(p: string): string {
  return (p ?? '')
    .replace(/\\/g, '/')
    .replace(/^\.\/+/, '')
    .replace(/^\/+/, '')
    .trim();
}

function resolveZipImagePath(
  declaredPath: string,
  zipEntrySet: Set<string>,
  zipPrefix: string
): string | null {
  const clean = normalizeZipPath(declaredPath);
  if (!clean) return null;

  const candidates = [
    clean,
    zipPrefix ? `${zipPrefix}${clean}` : '',
    clean.startsWith('images/') ? clean : `images/${clean}`,
    zipPrefix && !clean.startsWith('images/') ? `${zipPrefix}images/${clean}` : '',
  ].filter(Boolean);

  for (const cand of candidates) {
    if (zipEntrySet.has(cand)) return cand;
  }

  // Case-insensitive fallback match
  const lowerCandidates = new Set(candidates.map((c) => c.toLowerCase()));
  for (const entry of zipEntrySet) {
    if (lowerCandidates.has(entry.toLowerCase())) return entry;
  }

  return null;
}

export function summarizeNormalizedBundle(bundle: NormalizedQuestionBankBundle): BundleSummary {
  const typeCounts: Record<QuestionType, number> = {
    SCQ: 0,
    MCQ: 0,
    NUMERICAL: 0,
    AR: 0,
  };
  const difficultyCounts: Record<Difficulty, number> = {
    EASY: 0,
    MEDIUM: 0,
    HARD: 0,
  };
  const topicSet = new Set<string>();
  const chapterSet = new Set<string>(bundle.chapters || []);

  for (const q of bundle.questions) {
    typeCounts[q.type] += 1;
    difficultyCounts[q.difficulty] += 1;
    if (q.chapter) chapterSet.add(q.chapter);
    if (q.topic) topicSet.add(q.topic);
  }

  return {
    schemaVersion: bundle.schemaVersion,
    wasLegacyV1: bundle.wasLegacyV1,
    subject: bundle.subject,
    chapter: bundle.chapter,
    chapters: Array.from(chapterSet),
    exam: bundle.exam,
    targets: bundle.targets,
    totalQuestions: bundle.questions.length,
    typeCounts,
    difficultyCounts,
    topics: Array.from(topicSet).sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Parses and validates a Question Bank `questions.json` string (v1.0 backward-compatible & v2.0)
 * and verifies every declared `questionImage` and `solutionImage` path exists inside `zipEntryPaths`.
 */
export function parseAndValidateQuestionBankBundle(params: {
  rawJsonText: string;
  zipEntryPaths: string[];
  jsonEntryPath?: string;
}): BundleValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(params.rawJsonText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      ok: false,
      errors: [`Malformed questions.json: ${msg}`],
      warnings: [],
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errors: ['questions.json root must be a JSON object with subject, chapter, exam, and questions[].'],
      warnings: [],
    };
  }

  const raw = parsed as Partial<QuestionBankBundle>;
  const subject = typeof raw.subject === 'string' ? raw.subject.trim() : '';
  const topLevelChapter = typeof raw.chapter === 'string' ? raw.chapter.trim() : '';
  const declaredChapters = Array.isArray(raw.chapters)
    ? Array.from(
        new Set(
          raw.chapters
            .map((c) => (typeof c === 'string' ? c.trim() : ''))
            .filter(Boolean)
        )
      )
    : [];
  const exam = typeof raw.exam === 'string' ? raw.exam.trim() : 'General';

  if (!subject) errors.push('Missing required field: "subject".');
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    errors.push('Missing or empty "questions" array in questions.json.');
  } else {
    const anyQuestionHasChapter = raw.questions.some(
      (q) => q && typeof q === 'object' && typeof q.chapter === 'string' && q.chapter.trim().length > 0
    );
    if (!topLevelChapter && !anyQuestionHasChapter && declaredChapters.length === 0) {
      errors.push('Missing required field: "chapter" (or per-question "q.chapter" for multi-chapter bundles).');
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  const rawSchema = typeof raw.schemaVersion === 'string' ? raw.schemaVersion.trim() : '';
  const wasLegacyV1 = !rawSchema || rawSchema.startsWith('1.');
  const schemaVersion = rawSchema || '1.0';

  let targets: TargetMode[] = ['STORAGE', 'DPP', 'MOCK'];
  if (Array.isArray(raw.targets) && raw.targets.length > 0) {
    const cleanedTargets = raw.targets
      .map((t) => String(t).toUpperCase().trim() as TargetMode)
      .filter((t) => VALID_TARGETS.has(t));
    if (cleanedTargets.length > 0) {
      targets = Array.from(new Set(cleanedTargets));
    } else {
      warnings.push('Unrecognized targets in questions.json; defaulted to ["STORAGE", "DPP", "MOCK"].');
    }
  }

  const cleanZipEntries = params.zipEntryPaths
    .map(normalizeZipPath)
    .filter((p) => p && !p.endsWith('/') && !p.includes('__MACOSX/'));
  const zipEntrySet = new Set(cleanZipEntries);

  // Detect optional wrapper directory if questions.json lives inside a top-level folder
  const normalizedJsonPath = normalizeZipPath(params.jsonEntryPath || 'questions.json');
  const slashIdx = normalizedJsonPath.lastIndexOf('/');
  const zipPrefix = slashIdx >= 0 ? normalizedJsonPath.slice(0, slashIdx + 1) : '';

  const seenIds = new Set<string>();
  const normalizedQuestions: NormalizedBundleQuestion[] = [];
  const resolvedImagePaths = new Map<string, string>();
  const missingImages: string[] = [];

  (raw.questions ?? []).forEach((item, index) => {
    const label = `Question #${index + 1}${item?.id ? ` (${item.id})` : ''}`;
    if (!item || typeof item !== 'object') {
      errors.push(`${label}: invalid question object.`);
      return;
    }

    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id) {
      errors.push(`${label}: missing "id".`);
      return;
    }
    if (seenIds.has(id)) {
      errors.push(`${label}: duplicate question id "${id}".`);
      return;
    }
    seenIds.add(id);

    const rawType = item.type ? (String(item.type).toUpperCase().trim() as QuestionType) : 'SCQ';
    if (!VALID_TYPES.has(rawType)) {
      errors.push(`${label}: unsupported type "${String(item.type)}" (expected SCQ, MCQ, NUMERICAL, or AR).`);
      return;
    }
    const type: QuestionType = rawType;

    const rawDiff = item.difficulty
      ? (String(item.difficulty).toUpperCase().trim() as Difficulty)
      : 'MEDIUM';
    const difficulty: Difficulty = VALID_DIFFICULTIES.has(rawDiff) ? rawDiff : 'MEDIUM';

    const questionChapter =
      (typeof item.chapter === 'string' && item.chapter.trim()) ||
      topLevelChapter ||
      declaredChapters[0] ||
      '';
    if (!questionChapter) {
      errors.push(`${label}: missing "chapter" (neither q.chapter nor top-level chapter is set).`);
      return;
    }

    const topic =
      typeof item.topic === 'string' && item.topic.trim() ? item.topic.trim() : questionChapter;

    // Validate answer by question type
    let normalizedAnswer: string | string[];
    if (type === 'SCQ' || type === 'AR') {
      const single =
        typeof item.answer === 'string'
          ? item.answer.trim().toUpperCase()
          : Array.isArray(item.answer) && item.answer.length === 1
            ? String(item.answer[0]).trim().toUpperCase()
            : '';
      if (!VALID_OPTIONS.has(single)) {
        errors.push(`${label}: ${type} answer must be "A", "B", "C", or "D" (got ${JSON.stringify(item.answer)}).`);
        return;
      }
      normalizedAnswer = single;
    } else if (type === 'MCQ') {
      const arr = Array.isArray(item.answer)
        ? item.answer.map((x) => String(x).trim().toUpperCase())
        : typeof item.answer === 'string'
          ? item.answer
              .split(/[,\s]+/)
              .map((x) => x.trim().toUpperCase())
              .filter(Boolean)
          : [];
      const uniqueValid = Array.from(new Set(arr)).filter((o) => VALID_OPTIONS.has(o)).sort();
      if (uniqueValid.length === 0) {
        errors.push(`${label}: MCQ answer must be a non-empty array of A/B/C/D options.`);
        return;
      }
      normalizedAnswer = uniqueValid;
    } else {
      // NUMERICAL
      const numStr =
        typeof item.answer === 'number'
          ? String(item.answer)
          : typeof item.answer === 'string'
            ? item.answer.trim()
            : '';
      if (!numStr || Number.isNaN(Number(numStr))) {
        errors.push(`${label}: NUMERICAL answer must be a valid numeric string (got ${JSON.stringify(item.answer)}).`);
        return;
      }
      normalizedAnswer = numStr;
    }

    let answerRange: { min: number; max: number } | undefined;
    if (item.answerRange && typeof item.answerRange === 'object') {
      const min = Number(item.answerRange.min);
      const max = Number(item.answerRange.max);
      if (Number.isFinite(min) && Number.isFinite(max) && min <= max) {
        answerRange = { min, max };
      } else {
        warnings.push(`${label}: ignored invalid answerRange (${JSON.stringify(item.answerRange)}).`);
      }
    }

    const defaultMarks = getDefaultMarksForType(type);
    const marks: QuestionMarksRule = {
      correct:
        item.marks && Number.isFinite(Number(item.marks.correct))
          ? Number(item.marks.correct)
          : defaultMarks.correct,
      wrong:
        item.marks && Number.isFinite(Number(item.marks.wrong))
          ? Number(item.marks.wrong)
          : defaultMarks.wrong,
      ...(type === 'MCQ'
        ? {
            partial:
              item.marks && Number.isFinite(Number(item.marks.partial))
                ? Number(item.marks.partial)
                : (defaultMarks.partial ?? 1),
          }
        : item.marks && Number.isFinite(Number(item.marks.partial))
          ? { partial: Number(item.marks.partial) }
          : {}),
    };

    const qImgDecl = typeof item.questionImage === 'string' ? item.questionImage.trim() : '';
    const solImgDecl = typeof item.solutionImage === 'string' ? item.solutionImage.trim() : '';

    const resolvedQ = resolveZipImagePath(qImgDecl, zipEntrySet, zipPrefix);
    const resolvedSol = resolveZipImagePath(solImgDecl, zipEntrySet, zipPrefix);

    if (!resolvedQ) {
      missingImages.push(`${id}: missing questionImage "${qImgDecl || '(empty)'}"`);
    } else {
      resolvedImagePaths.set(qImgDecl, resolvedQ);
    }

    if (!resolvedSol) {
      missingImages.push(`${id}: missing solutionImage "${solImgDecl || '(empty)'}"`);
    } else {
      resolvedImagePaths.set(solImgDecl, resolvedSol);
    }

    if (!resolvedQ || !resolvedSol) return;

    normalizedQuestions.push({
      id,
      chapter: questionChapter,
      type,
      topic,
      difficulty,
      answer: normalizedAnswer,
      ...(answerRange ? { answerRange } : {}),
      marks,
      questionImage: qImgDecl,
      solutionImage: solImgDecl,
    });
  });

  if (missingImages.length > 0) {
    const preview = missingImages.slice(0, 8).join('; ');
    const more = missingImages.length > 8 ? ` (+${missingImages.length - 8} more)` : '';
    errors.push(`Missing image files inside ZIP (${missingImages.length}): ${preview}${more}`);
  }

  if (
    typeof raw.totalQuestions === 'number' &&
    raw.totalQuestions !== normalizedQuestions.length &&
    errors.length === 0
  ) {
    warnings.push(
      `totalQuestions header (${raw.totalQuestions}) differs from actual questions array length (${normalizedQuestions.length}); using ${normalizedQuestions.length}.`
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  // Register all unique chapters from bundleJson.chapters or per-question q.chapter values
  const questionUniqueChapters = Array.from(new Set(normalizedQuestions.map((q) => q.chapter)));
  const uniqueChapters =
    declaredChapters.length > 0
      ? Array.from(new Set([...declaredChapters, ...questionUniqueChapters]))
      : questionUniqueChapters;

  const displayChapter =
    topLevelChapter ||
    (uniqueChapters.length === 1
      ? uniqueChapters[0]
      : `${uniqueChapters.length} Chapters (${uniqueChapters.slice(0, 2).join(', ')}${uniqueChapters.length > 2 ? '…' : ''})`);

  const normalizedBundle: NormalizedQuestionBankBundle = {
    schemaVersion,
    wasLegacyV1,
    chapter: displayChapter,
    chapters: uniqueChapters,
    subject,
    exam,
    targets,
    totalQuestions: normalizedQuestions.length,
    questions: normalizedQuestions,
  };

  return {
    ok: true,
    bundle: normalizedBundle,
    summary: summarizeNormalizedBundle(normalizedBundle),
    errors: [],
    warnings,
    resolvedImagePaths,
  };
}

/**
 * Evaluates a single question response across SCQ, AR, MCQ (with JEE Advanced partial marking),
 * and NUMERICAL (exact numeric value or answerRange.min <= val <= answerRange.max).
 */
export function evaluateBankQuestionAnswer(
  question: Pick<StoredBankQuestion, 'id' | 'type' | 'answer' | 'answerRange' | 'marks'>,
  userResponse: BankUserResponse
): QuestionEvaluation {
  const maxMarks = question.marks.correct;
  const wrongMarks = question.marks.wrong;

  if (question.type === 'SCQ' || question.type === 'AR') {
    const selected = typeof userResponse === 'string' ? userResponse.trim().toUpperCase() : '';
    if (!selected) {
      return {
        questionId: question.id,
        status: 'unanswered',
        marksAwarded: 0,
        maxMarks,
        userAnswer: null,
        correctAnswer: question.answer,
      };
    }
    const expected = String(question.answer).trim().toUpperCase();
    const isCorrect = selected === expected;
    return {
      questionId: question.id,
      status: isCorrect ? 'correct' : 'wrong',
      marksAwarded: isCorrect ? maxMarks : wrongMarks,
      maxMarks,
      userAnswer: selected,
      correctAnswer: expected,
    };
  }

  if (question.type === 'MCQ') {
    const selectedArr = Array.isArray(userResponse)
      ? Array.from(new Set(userResponse.map((x) => String(x).trim().toUpperCase()))).filter(Boolean).sort()
      : [];
    const expectedArr = Array.isArray(question.answer)
      ? Array.from(new Set(question.answer.map((x) => String(x).trim().toUpperCase()))).sort()
      : [String(question.answer).trim().toUpperCase()];

    if (selectedArr.length === 0) {
      return {
        questionId: question.id,
        status: 'unanswered',
        marksAwarded: 0,
        maxMarks,
        userAnswer: [],
        correctAnswer: expectedArr,
      };
    }

    const expectedSet = new Set(expectedArr);
    const hasWrongOption = selectedArr.some((opt) => !expectedSet.has(opt));
    if (hasWrongOption) {
      return {
        questionId: question.id,
        status: 'wrong',
        marksAwarded: wrongMarks,
        maxMarks,
        userAnswer: selectedArr,
        correctAnswer: expectedArr,
      };
    }

    if (selectedArr.length === expectedArr.length) {
      return {
        questionId: question.id,
        status: 'correct',
        marksAwarded: maxMarks,
        maxMarks,
        userAnswer: selectedArr,
        correctAnswer: expectedArr,
      };
    }

    // JEE Advanced partial marking: +partial per correctly selected option when zero wrong options chosen
    const partialPerOption = question.marks.partial ?? 1;
    const partialScore = Math.min(maxMarks, selectedArr.length * partialPerOption);
    return {
      questionId: question.id,
      status: 'partial',
      marksAwarded: partialScore,
      maxMarks,
      userAnswer: selectedArr,
      correctAnswer: expectedArr,
    };
  }

  // NUMERICAL
  const rawInput = typeof userResponse === 'string' ? userResponse.trim() : '';
  if (!rawInput) {
    return {
      questionId: question.id,
      status: 'unanswered',
      marksAwarded: 0,
      maxMarks,
      userAnswer: null,
      correctAnswer: question.answer,
    };
  }

  const parsedVal = Number(rawInput);
  const expectedVal = Number(String(question.answer).trim());
  if (!Number.isFinite(parsedVal)) {
    return {
      questionId: question.id,
      status: 'wrong',
      marksAwarded: wrongMarks,
      maxMarks,
      userAnswer: rawInput,
      correctAnswer: question.answer,
    };
  }

  const inRange = question.answerRange
    ? parsedVal >= question.answerRange.min && parsedVal <= question.answerRange.max
    : false;
  const exactMatch = Number.isFinite(expectedVal) && Math.abs(parsedVal - expectedVal) <= 1e-4;
  const isCorrect = inRange || exactMatch;

  return {
    questionId: question.id,
    status: isCorrect ? 'correct' : 'wrong',
    marksAwarded: isCorrect ? maxMarks : wrongMarks,
    maxMarks,
    userAnswer: rawInput,
    correctAnswer: question.answer,
  };
}

export function evaluateBankSession(
  questions: StoredBankQuestion[],
  responses: Record<string, BankUserResponse>
): BankSessionEvaluation {
  const byQuestion: Record<string, QuestionEvaluation> = {};
  const byType: BankSessionEvaluation['byType'] = {
    SCQ: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
    MCQ: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
    NUMERICAL: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
    AR: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
  };
  const byDifficulty: BankSessionEvaluation['byDifficulty'] = {
    EASY: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
    MEDIUM: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
    HARD: { total: 0, correct: 0, partial: 0, wrong: 0, score: 0 },
  };

  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let partialCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  for (const q of questions) {
    const res = evaluateBankQuestionAnswer(q, responses[q.id] ?? null);
    byQuestion[q.id] = res;
    totalScore += res.marksAwarded;
    maxScore += res.maxMarks;

    const tBucket = byType[q.type];
    const dBucket = byDifficulty[q.difficulty];
    tBucket.total += 1;
    dBucket.total += 1;
    tBucket.score += res.marksAwarded;
    dBucket.score += res.marksAwarded;

    if (res.status === 'correct') {
      correctCount += 1;
      tBucket.correct += 1;
      dBucket.correct += 1;
    } else if (res.status === 'partial') {
      partialCount += 1;
      tBucket.partial += 1;
      dBucket.partial += 1;
    } else if (res.status === 'wrong') {
      wrongCount += 1;
      tBucket.wrong += 1;
      dBucket.wrong += 1;
    } else {
      unansweredCount += 1;
    }
  }

  const attempted = correctCount + partialCount + wrongCount;
  const accuracyPercent = attempted > 0 ? Math.round(((correctCount + partialCount * 0.5) / attempted) * 100) : 0;

  return {
    totalScore,
    maxScore,
    correctCount,
    partialCount,
    wrongCount,
    unansweredCount,
    accuracyPercent,
    byQuestion,
    byType,
    byDifficulty,
  };
}

/**
 * Fisher-Yates non-repeating shuffle with optional deterministic RNG for tests.
 */
function shuffleNonRepeating<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Filters stored questions by target mode, subject, chapter, topic, and difficulty,
 * then samples exact requested counts per QuestionType (SCQ / MCQ / NUMERICAL / AR)
 * without repeating any question.
 */
export function filterStoredQuestions(
  pool: StoredBankQuestion[],
  criteria: Omit<QuestionFilterCriteria, 'countsByType'>
): StoredBankQuestion[] {
  const subjectSet = new Set(criteria.subjects.map((s) => s.toLowerCase()));
  const chapterSet = new Set(criteria.chapters.map((c) => c.toLowerCase()));
  const topicSet = new Set(criteria.topics.map((t) => t.toLowerCase()));
  const diffSet = new Set(criteria.difficulties);

  return pool.filter((q) => {
    const targets = Array.isArray(q.targets) && q.targets.length > 0 ? q.targets : ['STORAGE', 'DPP', 'MOCK'];
    if (!targets.includes(criteria.targetMode)) return false;
    if (subjectSet.size > 0 && !subjectSet.has(q.subject.toLowerCase())) return false;
    if (chapterSet.size > 0 && !chapterSet.has(q.chapter.toLowerCase())) return false;
    if (topicSet.size > 0 && !topicSet.has(q.topic.toLowerCase())) return false;
    if (diffSet.size > 0 && !diffSet.has(q.difficulty)) return false;
    return true;
  });
}

export function sampleBankQuestionsByType(
  pool: StoredBankQuestion[],
  criteria: QuestionFilterCriteria,
  rng: () => number = Math.random
): {
  sampled: StoredBankQuestion[];
  availableByType: Record<QuestionType, number>;
  shortfalls: Array<{ type: QuestionType; requested: number; available: number }>;
} {
  const filtered = filterStoredQuestions(pool, criteria);
  const buckets: Record<QuestionType, StoredBankQuestion[]> = {
    SCQ: [],
    MCQ: [],
    NUMERICAL: [],
    AR: [],
  };

  for (const q of filtered) {
    buckets[q.type].push(q);
  }

  const availableByType: Record<QuestionType, number> = {
    SCQ: buckets.SCQ.length,
    MCQ: buckets.MCQ.length,
    NUMERICAL: buckets.NUMERICAL.length,
    AR: buckets.AR.length,
  };

  const sampled: StoredBankQuestion[] = [];
  const shortfalls: Array<{ type: QuestionType; requested: number; available: number }> = [];
  const typeOrder: QuestionType[] = ['SCQ', 'MCQ', 'AR', 'NUMERICAL'];

  for (const t of typeOrder) {
    const requested = Math.max(0, Math.floor(criteria.countsByType[t] || 0));
    if (requested === 0) continue;
    const shuffled = shuffleNonRepeating(buckets[t], rng);
    if (shuffled.length < requested) {
      shortfalls.push({ type: t, requested, available: shuffled.length });
    }
    sampled.push(...shuffled.slice(0, requested));
  }

  return { sampled, availableByType, shortfalls };
}

/**
 * Dynamic Subject -> Chapter -> Topic cascading filter helpers for Custom DPP & Mock Builder UI.
 */
export function getAvailableChaptersForSelection(
  pool: StoredBankQuestion[],
  selectedSubjects: string[]
): string[] {
  const subSet = new Set(selectedSubjects.map((s) => s.toLowerCase()));
  const filtered =
    subSet.size > 0
      ? pool.filter((q) => subSet.has(q.subject.toLowerCase()))
      : pool;
  return Array.from(new Set(filtered.map((q) => q.chapter).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
}

export function getAvailableTopicsForSelection(
  pool: StoredBankQuestion[],
  selectedSubjects: string[],
  selectedChapters: string[]
): string[] {
  const subSet = new Set(selectedSubjects.map((s) => s.toLowerCase()));
  const chapSet = new Set(selectedChapters.map((c) => c.toLowerCase()));
  const filtered = pool.filter((q) => {
    if (subSet.size > 0 && !subSet.has(q.subject.toLowerCase())) return false;
    if (chapSet.size > 0 && !chapSet.has(q.chapter.toLowerCase())) return false;
    return true;
  });
  return Array.from(new Set(filtered.map((q) => q.topic).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
}

export function pruneCascadeSelections(params: {
  pool: StoredBankQuestion[];
  selectedSubjects: string[];
  selectedChapters: string[];
  selectedTopics: string[];
}): {
  availableChapters: string[];
  availableTopics: string[];
  prunedChapters: string[];
  prunedTopics: string[];
} {
  const availableChapters = getAvailableChaptersForSelection(params.pool, params.selectedSubjects);
  const availChapSet = new Set(availableChapters.map((c) => c.toLowerCase()));
  const prunedChapters = params.selectedChapters.filter((c) => availChapSet.has(c.toLowerCase()));

  const availableTopics = getAvailableTopicsForSelection(
    params.pool,
    params.selectedSubjects,
    prunedChapters
  );
  const availTopicSet = new Set(availableTopics.map((t) => t.toLowerCase()));
  const prunedTopics = params.selectedTopics.filter((t) => availTopicSet.has(t.toLowerCase()));

  return {
    availableChapters,
    availableTopics,
    prunedChapters,
    prunedTopics,
  };
}
