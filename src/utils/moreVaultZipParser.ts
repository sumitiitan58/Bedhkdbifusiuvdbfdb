import type { MockTestRecord, TestQuestionRecord } from '../types';
import type {
  StoredBankQuestion,
  StoredQuestionBankMeta,
} from './questionBankBundle';
import { createSeoSlug } from './weeklySchedule';

export interface ZipEntryDescriptor {
  path: string;
  isDir: boolean;
  size?: number;
}

export interface ZipPdfImportItem {
  zipEntryPath: string;
  folderSegments: string[];
  fileName: string;
  cleanTitle: string;
}

export interface ZipMockBundleItem {
  /** Directory prefix inside the ZIP where questions.json lives ('' if at root) */
  bundleRootPrefix: string;
  questionsJsonPath: string;
  /** Target nested folder segments inside the destination More folder */
  folderSegments: string[];
  suggestedTitle: string;
}

export interface VaultZipImportPlan {
  /** Unique nested folder chains to create (in shallow -> deep order) */
  folderPaths: string[][];
  pdfItems: ZipPdfImportItem[];
  mockBundles: ZipMockBundleItem[];
  skippedFiles: string[];
  strippedWrapperName: string | null;
}

const IGNORED_PATH_SEGMENTS = new Set(['__MACOSX', '.git', '.svn', 'node_modules']);
const IGNORED_FILE_NAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

function cleanZipPath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/');
}

function isIgnoredZipEntry(cleanPath: string): boolean {
  if (!cleanPath || cleanPath === '/') return true;
  const segments = cleanPath.split('/').filter(Boolean);
  if (segments.length === 0) return true;
  for (const seg of segments) {
    if (IGNORED_PATH_SEGMENTS.has(seg)) return true;
    if (seg.startsWith('._')) return true;
  }
  const last = segments[segments.length - 1].toLowerCase();
  if (IGNORED_FILE_NAMES.has(last)) return true;
  return false;
}

export function cleanFileTitleFromName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  return (
    withoutExt
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Untitled'
  );
}

/**
 * Pure parser that analyzes any ZIP archive's entry list and plans an exact
 * nested folder + PDF + CBT Mock Test bundle import preserving the original
 * multi-folder hierarchy inside `/more` or any chosen subfolder.
 */
export function parseMoreVaultZipPlan(
  entries: ZipEntryDescriptor[],
  options: {
    zipFileName?: string;
    stripSingleRootWrapper?: boolean;
  } = {}
): VaultZipImportPlan {
  const stripSingleRootWrapper = options.stripSingleRootWrapper ?? false;

  const validEntries = entries
    .map((e) => ({
      ...e,
      path: cleanZipPath(e.path),
    }))
    .filter((e) => !isIgnoredZipEntry(e.path));

  // Optionally strip a single top-level wrapper folder ONLY if requested and all entries share it
  let strippedWrapperName: string | null = null;
  let normalizedEntries = validEntries;

  if (stripSingleRootWrapper && validEntries.length > 0) {
    const topSegments = new Set(
      validEntries.map((e) => e.path.split('/').filter(Boolean)[0]).filter(Boolean)
    );
    const hasRootFiles = validEntries.some(
      (e) => !e.isDir && e.path.split('/').filter(Boolean).length === 1
    );
    if (topSegments.size === 1 && !hasRootFiles) {
      const onlyRoot = Array.from(topSegments)[0];
      strippedWrapperName = onlyRoot;
      normalizedEntries = validEntries
        .map((e) => {
          const rest = e.path.slice(onlyRoot.length).replace(/^\/+/, '');
          return { ...e, path: rest };
        })
        .filter((e) => e.path.length > 0);
    }
  }

  // Step 1: Identify all directories containing questions.json (CBT Mock Test bundles)
  const mockBundles: ZipMockBundleItem[] = [];
  const bundlePrefixes: string[] = [];

  for (const entry of normalizedEntries) {
    if (entry.isDir) continue;
    const segments = entry.path.split('/').filter(Boolean);
    const fileName = segments[segments.length - 1];
    if (fileName.toLowerCase() !== 'questions.json') continue;

    const dirSegments = segments.slice(0, -1);
    const bundleRootPrefix = dirSegments.length > 0 ? `${dirSegments.join('/')}/` : '';
    bundlePrefixes.push(bundleRootPrefix);

    // If questions.json is inside `Mock_Folder/Test_01/questions.json`,
    // place the Mock Test card inside `Mock_Folder` (or root if questions.json is at root)
    // and name it after `Test_01` (or zipFileName if at root).
    const parentFolderSegments = dirSegments.length > 1 ? dirSegments.slice(0, -1) : [];
    const suggestedTitle =
      dirSegments.length > 0
        ? cleanFileTitleFromName(dirSegments[dirSegments.length - 1])
        : cleanFileTitleFromName(options.zipFileName || 'Imported CBT Mock Test');

    mockBundles.push({
      bundleRootPrefix,
      questionsJsonPath: strippedWrapperName
        ? `${strippedWrapperName}/${entry.path}`
        : entry.path,
      folderSegments: parentFolderSegments,
      suggestedTitle,
    });
  }

  const isInsideMockBundle = (relPath: string): boolean => {
    for (const prefix of bundlePrefixes) {
      if (prefix === '') {
        // Root itself is a mock bundle -> ignore its images/* and questions.json as standalone files
        const lower = relPath.toLowerCase();
        if (lower === 'questions.json' || lower.startsWith('images/')) return true;
      } else if (relPath.startsWith(prefix) || `${relPath}/` === prefix) {
        return true;
      }
    }
    return false;
  };

  // Step 2: Collect nested folders & PDF files outside Mock Test bundle internals
  const folderKeySet = new Map<string, string[]>();
  const registerFolderChain = (segments: string[]) => {
    for (let i = 1; i <= segments.length; i++) {
      const chain = segments.slice(0, i);
      const key = chain.map((s) => s.toLowerCase()).join('/');
      if (!folderKeySet.has(key)) {
        folderKeySet.set(key, chain);
      }
    }
  };

  for (const b of mockBundles) {
    if (b.folderSegments.length > 0) {
      registerFolderChain(b.folderSegments);
    }
  }

  const pdfItems: ZipPdfImportItem[] = [];
  const skippedFiles: string[] = [];

  for (const entry of normalizedEntries) {
    if (isInsideMockBundle(entry.path)) continue;

    const segments = entry.path.split('/').filter(Boolean);
    if (segments.length === 0) continue;

    if (entry.isDir) {
      registerFolderChain(segments);
      continue;
    }

    const fileName = segments[segments.length - 1];
    const folderSegments = segments.slice(0, -1);
    const originalZipPath = strippedWrapperName
      ? `${strippedWrapperName}/${entry.path}`
      : entry.path;

    if (fileName.toLowerCase().endsWith('.pdf')) {
      registerFolderChain(folderSegments);
      pdfItems.push({
        zipEntryPath: originalZipPath,
        folderSegments,
        fileName,
        cleanTitle: cleanFileTitleFromName(fileName),
      });
    } else {
      skippedFiles.push(originalZipPath);
    }
  }

  const folderPaths = Array.from(folderKeySet.values()).sort((a, b) => {
    if (a.length !== b.length) return a.length - b.length;
    return a.join('/').localeCompare(b.join('/'));
  });

  return {
    folderPaths,
    pdfItems,
    mockBundles,
    skippedFiles,
    strippedWrapperName,
  };
}

function letterToOptionIndex(letter: string): number {
  const upper = letter.trim().toUpperCase();
  if (upper === 'A') return 0;
  if (upper === 'B') return 1;
  if (upper === 'C') return 2;
  if (upper === 'D') return 3;
  return 0;
}

/**
 * Converts an imported Question Bank bundle into a live, published NTA CBT Mock Test
 * (`MockTestRecord` + `TestQuestionRecord[]`) ready for immediate launch at `/cbt-mocks/:slug`.
 */
export function buildMockTestFromBankQuestions(params: {
  bankMeta: StoredQuestionBankMeta;
  questions: StoredBankQuestion[];
  customTitle?: string;
  durationMinutes?: number;
  cohortId?: string;
  nowIso?: string;
}): {
  test: MockTestRecord;
  testQuestions: TestQuestionRecord[];
} {
  const { bankMeta, questions } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();
  const title =
    params.customTitle?.trim() ||
    `${bankMeta.subject} — ${bankMeta.chapter} (${bankMeta.exam})`.slice(0, 180);
  const testId = `mock-vault-${createSeoSlug(title).slice(0, 36)}-${Date.now().toString(36).slice(-5)}`;
  const slug = `${createSeoSlug(title).slice(0, 64)}-${testId.slice(-5)}`;

  const totalQuestions = questions.length;
  const positiveMarks = questions[0]?.marks?.correct ?? 4;
  const negativeMarks = Math.abs(questions[0]?.marks?.wrong ?? 1);
  const durationMinutes =
    params.durationMinutes && params.durationMinutes > 0
      ? params.durationMinutes
      : Math.max(15, Math.min(180, totalQuestions * 2));

  const examLower = (bankMeta.exam || '').toLowerCase();
  const examType: MockTestRecord['examType'] = examLower.includes('advanced')
    ? 'JEE Advanced'
    : examLower.includes('neet')
      ? 'NEET UG'
      : examLower.includes('board') || examLower.includes('cbse') || examLower.includes('bseb')
        ? 'Board Exam'
        : 'JEE Main';

  const test: MockTestRecord = {
    id: testId,
    title,
    slug,
    seoDescription: `Interactive NTA CBT Mock Test: ${title} with ${totalQuestions} questions and step-by-step solutions.`,
    isPublished: true,
    destination: 'cbt-mock',
    cohortId: params.cohortId || 'class-12-jee',
    cohortIds: ['class-11-jee', 'class-12-jee', 'jee-dropper'],
    examCategory: bankMeta.exam || 'JEE Main 2027',
    examType,
    syllabus: [
      {
        subject: bankMeta.subject || 'General',
        chapters:
          Array.isArray(bankMeta.chapters) && bankMeta.chapters.length > 0
            ? bankMeta.chapters
            : [bankMeta.chapter || 'Mixed Chapters'],
      },
    ],
    totalQuestions,
    totalMarks: totalQuestions * positiveMarks,
    durationMinutes,
    positiveMarks,
    negativeMarks,
    negativeMarkingEnabled: negativeMarks > 0,
    showSolutionsAfterSubmit: true,
    status: 'published',
    createdAtIso: nowIso,
  };

  const testQuestions: TestQuestionRecord[] = questions.map((q, idx) => {
    const qNum = idx + 1;
    const isMulti = q.type === 'MCQ';
    const isNumeric = q.type === 'NUMERICAL';
    const questionType: TestQuestionRecord['questionType'] = isNumeric
      ? 'integer'
      : isMulti
        ? 'multi-mcq'
        : 'single-mcq';

    const answerList = Array.isArray(q.answer) ? q.answer : [String(q.answer ?? 'A')];
    const correctOptionIndices = isNumeric
      ? undefined
      : answerList.map(letterToOptionIndex);

    return {
      id: `${testId}-q-${qNum}`,
      testId,
      questionNumber: qNum,
      subjectName: q.subject || bankMeta.subject || 'Physics',
      chapterName: q.chapter || bankMeta.chapter || 'General',
      questionType,
      questionText: q.topic ? `Topic: ${q.topic}` : `Question ${qNum}`,
      questionImageUrl: q.questionUrl,
      optionTexts: isNumeric ? undefined : ['Option A', 'Option B', 'Option C', 'Option D'],
      correctOptionIndices,
      numericalAnswer: isNumeric ? String(Array.isArray(q.answer) ? q.answer[0] : q.answer) : undefined,
      solutionImageUrl: q.solutionUrl,
      positiveMarks: q.marks?.correct ?? positiveMarks,
      negativeMarks: Math.abs(q.marks?.wrong ?? negativeMarks),
      testStatus: 'published',
    };
  });

  return { test, testQuestions };
}
