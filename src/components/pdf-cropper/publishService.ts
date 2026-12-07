import { JEE_2027_PCM_CHAPTERS } from '../../data/jee2027PcmSyllabus';
import {
  makeSafeDocId,
  saveMockTestWithQuestions,
  uploadPlatformFile,
} from '../../services/firestoreService';
import { assertAuthorizedAdminSession, expandWithDropperMirror } from '../../utils/cohortSync';
import { generateCleanSlug } from '../../utils/seoHelpers';
import type { MockTestRecord, TestQuestionRecord } from '../../types';
import type {
  PublishToBankResult,
  QuestionBankBundle,
} from './types';
import { sanitizeQuestionIdForFile } from './zipExporter';

function resolveSubjectId(subjectName: string): string {
  const s = subjectName.trim().toLowerCase();
  if (s.includes('chem')) return 'subj-chemistry';
  if (s.includes('math')) return 'subj-mathematics';
  if (s.includes('bio') || s.includes('botany') || s.includes('zoology')) return 'subj-biology';
  return 'subj-physics';
}

function matchChapterId(chapterName: string, subjectId: string): string | undefined {
  const norm = chapterName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!norm) return undefined;
  const found = JEE_2027_PCM_CHAPTERS.find((ch) => {
    if (ch.subjectId !== subjectId) return false;
    const chNorm = ch.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    return chNorm === norm || chNorm.includes(norm) || norm.includes(chNorm);
  });
  return found?.id;
}

function answerToQuestionMapping(answer: string): {
  questionType: 'single-mcq' | 'integer';
  correctOptionIndices?: number[];
  numericalAnswer?: string;
} {
  const clean = answer.trim().toUpperCase().replace(/[()]/g, '');
  const letterIdx = ['A', 'B', 'C', 'D'].indexOf(clean);
  if (letterIdx !== -1) {
    return {
      questionType: 'single-mcq',
      correctOptionIndices: [letterIdx],
    };
  }
  if (/^-?\d+(\.\d+)?$/.test(clean)) {
    return {
      questionType: 'integer',
      numericalAnswer: clean,
    };
  }
  return {
    questionType: 'single-mcq',
    correctOptionIndices: [0],
  };
}

/**
 * Default Firebase/Firestore publisher for Prepskm Question Bank (/dpp and /cbt-mocks).
 * Enforces authorized Admin Gmail verification before uploading assets or writing to Firestore.
 */
export async function publishBundleToPrepskmBank(
  bundle: QuestionBankBundle,
  onProgress?: (uploaded: number, total: number) => void
): Promise<PublishToBankResult> {
  assertAuthorizedAdminSession();

  if (bundle.cards.length === 0) {
    return { ok: false, message: 'No cropped questions available to publish.' };
  }

  const ext = bundle.imageFormat === 'png' ? 'png' : 'webp';
  const mime = bundle.imageFormat === 'png' ? 'image/png' : 'image/webp';
  const subjectId = resolveSubjectId(bundle.manifest.subject);
  const chapterId = matchChapterId(bundle.manifest.chapter, subjectId);
  const testId = makeSafeDocId(
    `${bundle.destination}-${generateCleanSlug(bundle.title || bundle.manifest.chapter)}`
  );

  const syncedCohorts = expandWithDropperMirror([bundle.cohortId]).cohorts;
  const questions: Omit<TestQuestionRecord, 'createdAt' | 'updatedAt'>[] = [];

  for (let i = 0; i < bundle.cards.length; i++) {
    const card = bundle.cards[i];
    const safeId = sanitizeQuestionIdForFile(card.id, i);

    const primaryBlob =
      bundle.cropMode === 'full-card'
        ? card.fullCardBlob ?? card.questionBlob
        : bundle.cropMode === 'solution-only'
          ? card.solutionBlob
          : card.questionBlob ?? card.fullCardBlob;

    let questionImageUrl: string | undefined;
    let solutionImageUrl: string | undefined;

    if (primaryBlob) {
      const qFile = new File([primaryBlob], `${testId}_${safeId}_q.${ext}`, { type: mime });
      const uploaded = await uploadPlatformFile({
        folder: 'questions',
        file: qFile,
        kind: 'image',
      });
      questionImageUrl = uploaded.downloadUrl;
    }

    if (bundle.cropMode === 'both' && card.solutionBlob) {
      const sFile = new File([card.solutionBlob], `${testId}_${safeId}_sol.${ext}`, {
        type: mime,
      });
      const uploadedSol = await uploadPlatformFile({
        folder: 'questions',
        file: sFile,
        kind: 'image',
      });
      solutionImageUrl = uploadedSol.downloadUrl;
    }

    const mappedAns = answerToQuestionMapping(card.answer);
    questions.push({
      id: `${testId}-q${String(i + 1).padStart(3, '0')}`,
      testId,
      questionNumber: i + 1,
      subjectName: bundle.manifest.subject || 'Physics',
      chapterName: card.chapter || bundle.manifest.chapter,
      questionType: mappedAns.questionType,
      questionText: `${card.id} · ${card.topic} (${card.difficulty})`,
      ...(questionImageUrl ? { questionImageUrl } : {}),
      ...(mappedAns.questionType === 'single-mcq'
        ? {
            optionTexts: ['(A)', '(B)', '(C)', '(D)'],
            correctOptionIndices: mappedAns.correctOptionIndices,
          }
        : {
            numericalAnswer: mappedAns.numericalAnswer,
          }),
      ...(solutionImageUrl ? { solutionImageUrl } : {}),
      solutionText: card.answer ? `Correct Answer: ${card.answer}` : undefined,
      sourcePageNumber: card.pageNumber,
      positiveMarks: 4,
      negativeMarks: 1,
      testStatus: 'published',
    });

    onProgress?.(i + 1, bundle.cards.length);
  }

  const testRecord: Omit<MockTestRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'> = {
    id: testId,
    title:
      bundle.title.trim() ||
      `${bundle.manifest.chapter} — ${bundle.destination === 'dpp' ? 'Chapter DPP' : 'CBT Mock'} (${questions.length} Qs)`,
    slug: generateCleanSlug(bundle.title || bundle.manifest.chapter, testId),
    destination: bundle.destination,
    cohortId: bundle.cohortId,
    cohortIds: syncedCohorts,
    subjectId,
    ...(chapterId ? { chapterId } : {}),
    examCategory:
      bundle.destination === 'dpp' ? 'Chapter-Wise DPP' : bundle.manifest.exam || 'JEE Main 2027',
    syllabus: [
      {
        subject: bundle.manifest.subject || 'Physics',
        chapters: [bundle.manifest.chapter || 'General'],
      },
    ],
    totalQuestions: questions.length,
    totalMarks: questions.length * 4,
    durationMinutes: Math.max(15, Math.min(180, questions.length * 2)),
    positiveMarks: 4,
    negativeMarks: 1,
    negativeMarkingEnabled: true,
    showSolutionsAfterSubmit: true,
    status: 'published',
    isPublished: true,
  };

  await saveMockTestWithQuestions(testRecord, questions, false);

  return {
    ok: true,
    testId,
    message: `Published ${questions.length} cropped questions to Prepskm ${
      bundle.destination === 'dpp' ? 'Chapter DPPs (/dpp)' : 'CBT Mocks (/cbt-mocks)'
    }.`,
  };
}
