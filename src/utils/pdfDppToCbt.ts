import type {
  ExamType,
  MockTestRecord,
  StudentCohortId,
  StudyMaterialRecord,
  TestQuestionRecord,
} from '../types';
import {
  requestGeminiPdfExtraction,
  type GeminiExtractedQuestion,
} from '../services/geminiClient';
import { saveMockTestWithQuestions } from '../services/firestoreService';
import { expandWithDropperMirror } from './cohortSync';
import { resolveAssetUrl } from './instantUpload';
import { getDefaultExamInstructions } from './examPresets';
import { generateCleanSlug } from './seoHelpers';

export interface BlueprintMarkingScheme {
  examType: ExamType;
  examCategory: string;
  positiveMarks: number;
  negativeMarks: number;
  negativeMarkingEnabled: boolean;
  defaultDurationMinutes: number;
}

/**
 * Determines whether a study material PDF is eligible for Admin 1-click "Convert to CBT".
 * Eligible items include DPP PDFs, PYQ/DPP practice sheets, worksheets, or question banks.
 */
export function isConvertibleDppPdf(
  material: Pick<StudyMaterialRecord, 'title' | 'sectionName' | 'resourceType' | 'mediaType' | 'fileUrl'>
): boolean {
  if (material.mediaType === 'video') return false;
  if (!material.fileUrl || !material.fileUrl.trim()) return false;

  const combined = `${material.resourceType ?? ''} ${material.sectionName ?? ''} ${material.title ?? ''}`.toLowerCase();
  return /(^|[^a-z])(dpps?|daily[\s_-]?practice|pyqs?|previous[\s_-]?year|worksheet|assignment|problem[\s_-]?sheet|question[\s_-]?bank|practice[\s_-]?sheet|mock)([^a-z]|$)/i.test(
    combined
  );
}

/**
 * Resolves the exact 2026-27 Prepskm Blueprint marking & timing scheme from a PDF's assigned cohorts:
 * - JEE (11/12/Dropper): +4 / -1, 60 min (or scaled by question count)
 * - NEET (11/12/Dropper): +4 / -1, 30 min
 * - CBSE Board (Class 9, 10, 11 Board, 12 Board): +1 / 0, 30 min
 */
export function resolveBlueprintMarkingScheme(
  cohorts: StudentCohortId[],
  questionCount = 25
): BlueprintMarkingScheme {
  const lower = cohorts.map((c) => c.toLowerCase());
  const isJee = lower.some((c) => c.includes('jee'));
  const isNeet = lower.some((c) => c.includes('neet'));
  const isBoard = lower.some(
    (c) =>
      c.includes('board') ||
      c.includes('cbse') ||
      c.includes('bseb') ||
      c === 'class-9' ||
      c === 'class-10'
  );

  if (isJee && !isNeet) {
    return {
      examType: 'JEE Main',
      examCategory: 'JEE Main Chapter DPP (CBT)',
      positiveMarks: 4,
      negativeMarks: 1,
      negativeMarkingEnabled: true,
      defaultDurationMinutes: Math.max(15, Math.min(90, Math.round(questionCount * 2.4))),
    };
  }

  if (isNeet && !isJee) {
    return {
      examType: 'NEET UG',
      examCategory: 'NEET UG Chapter DPP (CBT)',
      positiveMarks: 4,
      negativeMarks: 1,
      negativeMarkingEnabled: true,
      defaultDurationMinutes: Math.max(15, Math.min(60, Math.round(questionCount * 1.2))),
    };
  }

  if (isJee && isNeet) {
    return {
      examType: 'JEE Main',
      examCategory: 'JEE / NEET Chapter DPP (CBT)',
      positiveMarks: 4,
      negativeMarks: 1,
      negativeMarkingEnabled: true,
      defaultDurationMinutes: Math.max(15, Math.min(75, Math.round(questionCount * 2))),
    };
  }

  if (isBoard) {
    return {
      examType: 'Board Exam',
      examCategory: 'CBSE Board Objective DPP (CBT)',
      positiveMarks: 1,
      negativeMarks: 0,
      negativeMarkingEnabled: false,
      defaultDurationMinutes: Math.max(15, Math.min(45, Math.round(questionCount * 1.4))),
    };
  }

  return {
    examType: 'JEE Main',
    examCategory: 'Chapter DPP (CBT)',
    positiveMarks: 4,
    negativeMarks: 1,
    negativeMarkingEnabled: true,
    defaultDurationMinutes: Math.max(15, Math.min(60, Math.round(questionCount * 2))),
  };
}

/**
 * Pure builder that maps a source DPP PDF + extracted questions into a published
 * MockTestRecord + TestQuestionRecord[] preserving the EXACT title, subject, chapter,
 * serialCode linkage, and classes/cohorts (with automatic Dropper mirroring).
 */
export function buildConvertedCbtFromPdf(params: {
  material: StudyMaterialRecord;
  subjectName: string;
  chapterName: string;
  extractedQuestions: GeminiExtractedQuestion[];
  nowIso?: string;
}): {
  testRecord: MockTestRecord;
  questionRecords: TestQuestionRecord[];
} {
  const { material, subjectName, chapterName, extractedQuestions } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  // Preserve exact classes/cohorts from the source PDF and mirror Dropper automatically
  const rawCohorts =
    Array.isArray(material.cohorts) && material.cohorts.length > 0
      ? material.cohorts
      : ['class-12-jee'];
  const { cohorts: expandedCohorts } = expandWithDropperMirror(rawCohorts);
  const finalCohorts = expandedCohorts.length > 0 ? expandedCohorts : rawCohorts;
  const primaryCohort = finalCohorts[0];

  const validExtracted = extractedQuestions.filter(
    (q) => q && typeof q.questionText === 'string' && q.questionText.trim().length > 0
  );
  if (validExtracted.length === 0) {
    throw new Error('No readable questions were detected inside this PDF. Try a clearer text/vector DPP PDF.');
  }

  const scheme = resolveBlueprintMarkingScheme(finalCohorts, validExtracted.length);
  const safeBaseId = material.id
    .replace(/^mat-/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 48);
  const testId = `dpp-cbt-${safeBaseId}`;

  const questionRecords: TestQuestionRecord[] = validExtracted.map((q, idx) => {
    const qNum = idx + 1;
    const isInteger = q.questionType === 'integer';
    const isMulti = q.questionType === 'multi-mcq';

    const normalizedOptions = isInteger
      ? undefined
      : Array.isArray(q.optionTexts) && q.optionTexts.length >= 2
        ? q.optionTexts.slice(0, 4).map((opt) => String(opt ?? '').trim() || 'Option')
        : ['Option A', 'Option B', 'Option C', 'Option D'];

    const normalizedCorrectIndices = isInteger
      ? undefined
      : Array.isArray(q.correctOptionIndices) && q.correctOptionIndices.length > 0
        ? q.correctOptionIndices.filter((n) => Number.isInteger(n) && n >= 0 && n < 4)
        : [0];

    return {
      id: `${testId}-q${qNum}`,
      testId,
      questionNumber: qNum,
      subjectName: q.subjectName?.trim() || subjectName,
      chapterName: q.chapterName?.trim() || chapterName,
      questionType: isInteger ? 'integer' : isMulti ? 'multi-mcq' : 'single-mcq',
      questionText: q.questionText.trim(),
      optionTexts: normalizedOptions,
      correctOptionIndices:
        normalizedCorrectIndices && normalizedCorrectIndices.length > 0
          ? normalizedCorrectIndices
          : isInteger
            ? undefined
            : [0],
      numericalAnswer: isInteger ? String(q.numericalAnswer ?? '0').trim() : undefined,
      solutionText:
        q.solutionText?.trim() || 'Refer to the source DPP PDF for detailed step-by-step derivation.',
      positiveMarks: scheme.positiveMarks,
      negativeMarks: scheme.negativeMarks,
      testStatus: 'published',
    };
  });

  const totalQuestions = questionRecords.length;
  const totalMarks = totalQuestions * scheme.positiveMarks;

  const testRecord: MockTestRecord = {
    id: testId,
    // Keep the EXACT same title as the source DPP PDF
    title: material.title.trim(),
    slug: generateCleanSlug(`${material.title} cbt dpp`),
    seoDescription: `${material.title} — Timed Objective CBT DPP for ${chapterName} (${subjectName})`,
    isPublished: true,
    destination: 'dpp',
    cohortId: primaryCohort,
    cohortIds: finalCohorts,
    sourceMaterialId: material.id,
    sourceSerialCode: material.serialCode,
    examCategory: scheme.examCategory,
    examType: scheme.examType,
    syllabus: [{ subject: subjectName, chapters: [chapterName] }],
    instructions: getDefaultExamInstructions({
      examType: scheme.examType,
      durationMinutes: scheme.defaultDurationMinutes,
      positiveMarks: scheme.positiveMarks,
      negativeMarks: scheme.negativeMarks,
      negativeMarkingEnabled: scheme.negativeMarkingEnabled,
      totalQuestions,
    }),
    subjectId: material.subjectId,
    chapterId: material.chapterId,
    subjectRanges: [{ subjectName, startQ: 1, endQ: totalQuestions }],
    totalQuestions,
    totalMarks,
    durationMinutes: scheme.defaultDurationMinutes,
    positiveMarks: scheme.positiveMarks,
    negativeMarks: scheme.negativeMarks,
    negativeMarkingEnabled: scheme.negativeMarkingEnabled,
    showSolutionsAfterSubmit: true,
    status: 'published',
    createdAtIso: nowIso,
  };

  return { testRecord, questionRecords };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 14);
  const pages: string[] = [];

  for (let p = 1; p <= maxPages; p += 1) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      pages.push(`--- Page ${p} ---\n${pageText}`);
    }
  }
  return pages.join('\n\n');
}

/**
 * Admin 1-Click Pipeline:
 * Downloads the DPP PDF bytes, extracts exam-ready questions via server-side Gemini PDF extractor,
 * builds a published CBT MockTestRecord with the exact same title & classes, and persists it to Firebase.
 */
export async function convertPdfMaterialToCbt(params: {
  material: StudyMaterialRecord;
  subjectName: string;
  chapterName: string;
  onProgress?: (status: string) => void;
}): Promise<{
  testRecord: MockTestRecord;
  questionCount: number;
}> {
  const { material, subjectName, chapterName, onProgress } = params;
  const resolvedUrl = await resolveAssetUrl(material.fileUrl);
  if (!resolvedUrl) {
    throw new Error('Source PDF URL is empty or invalid.');
  }

  onProgress?.('Fetching DPP PDF...');
  const response = await fetch(resolvedUrl);
  if (!response.ok) {
    throw new Error(`Could not fetch source PDF (HTTP ${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Source PDF file is empty.');
  }

  const scheme = resolveBlueprintMarkingScheme(material.cohorts ?? []);
  const MAX_DIRECT_PDF_BYTES = 6 * 1024 * 1024;
  let extracted: GeminiExtractedQuestion[] = [];

  if (buffer.byteLength <= MAX_DIRECT_PDF_BYTES) {
    onProgress?.('Extracting questions with AI...');
    const fileBase64 = arrayBufferToBase64(buffer);
    extracted = await requestGeminiPdfExtraction({
      fileBase64,
      mimeType: 'application/pdf',
      defaultSubject: subjectName,
      examType: scheme.examType,
      maxQuestions: 30,
    });
  } else {
    onProgress?.('Reading large PDF pages...');
    const rawTextInput = await extractTextFromPdfBuffer(buffer);
    if (!rawTextInput.trim()) {
      throw new Error('Large PDF has no selectable text layer. Please upload a PDF under 6 MB.');
    }
    onProgress?.('Structuring CBT questions with AI...');
    extracted = await requestGeminiPdfExtraction({
      rawTextInput: rawTextInput.slice(0, 60_000),
      defaultSubject: subjectName,
      examType: scheme.examType,
      maxQuestions: 30,
    });
  }

  onProgress?.('Publishing CBT with same title & classes...');
  const { testRecord, questionRecords } = buildConvertedCbtFromPdf({
    material,
    subjectName,
    chapterName,
    extractedQuestions: extracted,
  });

  await saveMockTestWithQuestions(testRecord, questionRecords, false);

  return {
    testRecord,
    questionCount: questionRecords.length,
  };
}
