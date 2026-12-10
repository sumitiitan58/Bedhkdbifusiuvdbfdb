import JSZip from 'jszip';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  get as rtdbGet,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import {
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import { db, rtdb, storage, storageBucketName } from '../firebase/config';
import {
  buildBankStorageImagePath,
  parseAndValidateQuestionBankBundle,
  slugifyBankSegment,
  summarizeNormalizedBundle,
  type BundleSummary,
  type BundleValidationResult,
  type NormalizedQuestionBankBundle,
  type QuestionBankBundle,
  type StoredBankQuestion,
  type StoredQuestionBankMeta,
} from '../utils/questionBankBundle';

export const QUESTION_BANKS_UPDATED_EVENT = 'prepskm:question-banks-updated';

const RTDB_BANKS_PATH = 'question_banks_v2';
const RTDB_BANK_QUESTIONS_PATH = 'question_banks_v2_questions';
const UPLOAD_CONCURRENCY = 10;
const FIRESTORE_BATCH_LIMIT = 400;

export interface ParsedZipBundleHandle {
  fileName: string;
  fileSizeBytes: number;
  zip: JSZip;
  bundle: NormalizedQuestionBankBundle;
  summary: BundleSummary;
  resolvedImagePaths: Map<string, string>;
  warnings: string[];
}

export interface BundleUploadProgress {
  phase: 'uploading-images' | 'writing-database' | 'done';
  uploadedImages: number;
  totalImages: number;
  retriedCount: number;
  writtenDocs: number;
  totalDocs: number;
  currentItem: string;
  percent: number;
}

export interface BundleUploadResult {
  bankMeta: StoredQuestionBankMeta;
  questions: StoredBankQuestion[];
  firestoreSynced: boolean;
  rtdbSynced: boolean;
  retriedCount: number;
}

function sanitizeRtdbKey(key: string): string {
  return key.replace(/[.#$/\[\]]/g, '_').slice(0, 128);
}

function inferImageContentType(filePath: string): { contentType: string; ext: string } {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return { contentType: 'image/png', ext: 'png' };
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return { contentType: 'image/jpeg', ext: 'jpg' };
  }
  if (lower.endsWith('.svg')) return { contentType: 'image/svg+xml', ext: 'svg' };
  return { contentType: 'image/webp', ext: 'webp' };
}

function makeBankId(subject: string, chapter: string, exam: string): string {
  const sub = slugifyBankSegment(subject).slice(0, 24);
  const chap = slugifyBankSegment(chapter).slice(0, 32);
  const ex = slugifyBankSegment(exam).slice(0, 20);
  const suffix = Date.now().toString(36).slice(-5);
  return `qbank-${sub}-${chap}-${ex}-${suffix}`;
}

export function dispatchQuestionBanksUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(QUESTION_BANKS_UPDATED_EVENT));
}

/**
 * Unpacks a `.zip` file client-side via JSZip, locates & validates `questions.json`
 * (v1.0 backward-compatible & v2.0), and checks EVERY `questionImage` and `solutionImage`
 * exists inside the archive before returning a ready-to-upload handle.
 */
export async function inspectQuestionBankZipFile(
  file: File
): Promise<{ ok: true; handle: ParsedZipBundleHandle } | { ok: false; errors: string[]; warnings: string[] }> {
  if (!file.name.toLowerCase().endsWith('.zip')) {
    return {
      ok: false,
      errors: [`Unsupported file "${file.name}". Please upload a standardized .zip Question Bank bundle.`],
      warnings: [],
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to read ZIP archive';
    return {
      ok: false,
      errors: [`Corrupted or unreadable ZIP file: ${msg}`],
      warnings: [],
    };
  }

  const allPaths = Object.keys(zip.files).filter(
    (p) => !zip.files[p].dir && !p.includes('__MACOSX/')
  );

  // Find questions.json at root or inside a single top-level wrapper folder
  const jsonEntryPath =
    allPaths.find((p) => p.toLowerCase() === 'questions.json') ||
    allPaths.find((p) => p.toLowerCase().endsWith('/questions.json'));

  if (!jsonEntryPath) {
    return {
      ok: false,
      errors: ['Missing "questions.json" inside the ZIP bundle. Expected questions.json alongside images/*.webp.'],
      warnings: [],
    };
  }

  const jsonFile = zip.file(jsonEntryPath);
  if (!jsonFile) {
    return {
      ok: false,
      errors: ['Unable to read "questions.json" from the ZIP archive.'],
      warnings: [],
    };
  }

  const rawJsonText = await jsonFile.async('string');
  const validation: BundleValidationResult = parseAndValidateQuestionBankBundle({
    rawJsonText,
    zipEntryPaths: allPaths,
    jsonEntryPath,
  });

  if (!validation.ok || !validation.bundle || !validation.summary || !validation.resolvedImagePaths) {
    return {
      ok: false,
      errors: validation.errors,
      warnings: validation.warnings,
    };
  }

  return {
    ok: true,
    handle: {
      fileName: file.name,
      fileSizeBytes: file.size,
      zip,
      bundle: validation.bundle,
      summary: validation.summary,
      resolvedImagePaths: validation.resolvedImagePaths,
      warnings: validation.warnings,
    },
  };
}

async function uploadImageWithRetry(params: {
  storagePath: string;
  blob: Blob;
  contentType: string;
  maxAttempts?: number;
  onRetry?: () => void;
}): Promise<string> {
  const { storagePath, blob, contentType, maxAttempts = 3, onRetry } = params;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const fileRef = storageRef(storage, storagePath);
      const snap = await uploadBytes(fileRef, blob, {
        contentType,
        cacheControl: 'public, max-age=31536000',
      });
      return await getDownloadURL(snap.ref);
    } catch (err) {
      lastErr = err;
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      // Do not retry hard auth/bucket configuration errors
      if (
        code === 'storage/unauthorized' ||
        code === 'storage/unauthenticated' ||
        code === 'storage/bucket-not-found'
      ) {
        throw new Error(
          `Firebase Storage rejected upload to "${storageBucketName}" (${code}). Check admin sign-in & storage.rules for /banks/.`
        );
      }
      if (attempt < maxAttempts) {
        onRetry?.();
        await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt - 1)));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Uploads all validated `.webp` question & solution images in concurrent batches of 10
 * to `banks/{subjectSlug}/{chapterSlug}/{id}_q.webp` and `_sol.webp`, then batch-writes
 * question documents to Firestore (`question_banks/{bankId}/questions`) and RTDB mirror.
 */
export async function importValidatedQuestionBankBundle(params: {
  handle: ParsedZipBundleHandle;
  uploadedBy: string;
  onProgress?: (progress: BundleUploadProgress) => void;
  shouldCancel?: () => boolean;
}): Promise<BundleUploadResult> {
  const { handle, uploadedBy, onProgress, shouldCancel } = params;
  const { bundle, zip, resolvedImagePaths } = handle;
  const summary = summarizeNormalizedBundle(bundle);
  const bankId = makeBankId(bundle.subject, bundle.chapter, bundle.exam);
  const subjectSlug = slugifyBankSegment(bundle.subject);
  const chapterSlug = slugifyBankSegment(bundle.chapter);
  const createdAt = new Date().toISOString();

  // Build flat upload task queue (2 images per question: _q & _sol)
  interface ImageUploadTask {
    questionId: string;
    kind: 'q' | 'sol';
    zipEntryPath: string;
    storagePath: string;
    contentType: string;
  }

  const tasks: ImageUploadTask[] = [];
  for (const q of bundle.questions) {
    const qZipPath = resolvedImagePaths.get(q.questionImage) || q.questionImage;
    const solZipPath = resolvedImagePaths.get(q.solutionImage) || q.solutionImage;
    const qInfo = inferImageContentType(qZipPath);
    const solInfo = inferImageContentType(solZipPath);

    tasks.push({
      questionId: q.id,
      kind: 'q',
      zipEntryPath: qZipPath,
      storagePath: buildBankStorageImagePath({
        subject: bundle.subject,
        chapter: q.chapter,
        questionId: q.id,
        kind: 'q',
        extension: qInfo.ext,
      }),
      contentType: qInfo.contentType,
    });
    tasks.push({
      questionId: q.id,
      kind: 'sol',
      zipEntryPath: solZipPath,
      storagePath: buildBankStorageImagePath({
        subject: bundle.subject,
        chapter: q.chapter,
        questionId: q.id,
        kind: 'sol',
        extension: solInfo.ext,
      }),
      contentType: solInfo.contentType,
    });
  }

  const totalImages = tasks.length;
  let uploadedImages = 0;
  let retriedCount = 0;
  const urlMap = new Map<string, string>(); // `${questionId}:${kind}` -> downloadUrl

  onProgress?.({
    phase: 'uploading-images',
    uploadedImages: 0,
    totalImages,
    retriedCount: 0,
    writtenDocs: 0,
    totalDocs: bundle.questions.length,
    currentItem: tasks[0]?.storagePath ?? '',
    percent: 2,
  });

  // Concurrent batch pool (10 files at a time)
  let nextIndex = 0;
  const runWorker = async () => {
    while (nextIndex < tasks.length) {
      if (shouldCancel?.()) {
        throw new Error('Import cancelled by administrator.');
      }
      const task = tasks[nextIndex];
      nextIndex += 1;

      const zipEntry = zip.file(task.zipEntryPath);
      if (!zipEntry) {
        throw new Error(`Missing ZIP entry during upload: ${task.zipEntryPath}`);
      }

      const blob = await zipEntry.async('blob');
      const downloadUrl = await uploadImageWithRetry({
        storagePath: task.storagePath,
        blob,
        contentType: task.contentType,
        onRetry: () => {
          retriedCount += 1;
        },
      });

      urlMap.set(`${task.questionId}:${task.kind}`, downloadUrl);
      uploadedImages += 1;

      const pct = Math.min(82, Math.max(4, Math.round((uploadedImages / Math.max(1, totalImages)) * 82)));
      onProgress?.({
        phase: 'uploading-images',
        uploadedImages,
        totalImages,
        retriedCount,
        writtenDocs: 0,
        totalDocs: bundle.questions.length,
        currentItem: `${task.questionId}_${task.kind}.webp`,
        percent: pct,
      });
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(UPLOAD_CONCURRENCY, tasks.length) }, () => runWorker())
  );

  const storedQuestions: StoredBankQuestion[] = bundle.questions.map((q) => ({
    id: q.id,
    bankId,
    subject: bundle.subject,
    chapter: q.chapter,
    topic: q.topic,
    difficulty: q.difficulty,
    type: q.type,
    answer: q.answer,
    ...(q.answerRange ? { answerRange: q.answerRange } : {}),
    marks: q.marks,
    questionUrl: urlMap.get(`${q.id}:q`) || '',
    solutionUrl: urlMap.get(`${q.id}:sol`) || '',
    targets: bundle.targets,
    createdAt,
    exam: bundle.exam,
  }));

  const bankMeta: StoredQuestionBankMeta = {
    bankId,
    schemaVersion: bundle.schemaVersion,
    subject: bundle.subject,
    subjectSlug,
    chapter: bundle.chapter,
    chapters: summary.chapters,
    chapterSlug,
    exam: bundle.exam,
    targets: bundle.targets,
    totalQuestions: storedQuestions.length,
    typeCounts: summary.typeCounts,
    difficultyCounts: summary.difficultyCounts,
    topics: summary.topics,
    createdAt,
    uploadedBy,
  };

  onProgress?.({
    phase: 'writing-database',
    uploadedImages,
    totalImages,
    retriedCount,
    writtenDocs: 0,
    totalDocs: storedQuestions.length,
    currentItem: 'Saving question bank metadata & questions...',
    percent: 85,
  });

  // 1. Write to Firebase Realtime Database mirror (always instant, unaffected by Firestore daily quota)
  let rtdbSynced = false;
  if (rtdb) {
    try {
      const bankKey = sanitizeRtdbKey(bankId);
      await rtdbSet(rtdbRef(rtdb, `${RTDB_BANKS_PATH}/${bankKey}`), bankMeta);

      // Chunk RTDB question writes in batches of 200
      for (let i = 0; i < storedQuestions.length; i += 200) {
        const chunk = storedQuestions.slice(i, i + 200);
        const updates: Record<string, StoredBankQuestion> = {};
        for (const q of chunk) {
          updates[sanitizeRtdbKey(q.id)] = q;
        }
        await rtdbUpdate(rtdbRef(rtdb, `${RTDB_BANK_QUESTIONS_PATH}/${bankKey}`), updates);
        onProgress?.({
          phase: 'writing-database',
          uploadedImages,
          totalImages,
          retriedCount,
          writtenDocs: Math.min(storedQuestions.length, i + chunk.length),
          totalDocs: storedQuestions.length,
          currentItem: `Synced ${Math.min(storedQuestions.length, i + chunk.length)}/${storedQuestions.length} questions`,
          percent: 85 + Math.round(((i + chunk.length) / storedQuestions.length) * 10),
        });
      }
      rtdbSynced = true;
    } catch (err) {
      console.warn('[Prepskm] RTDB question bank sync skipped:', err);
    }
  }

  // 2. Batch-write to Firestore (`question_banks/{bankId}` + `question_banks/{bankId}/questions/{id}`)
  let firestoreSynced = false;
  try {
    await setDoc(doc(db, 'question_banks', bankId), {
      ...bankMeta,
      createdAtServer: serverTimestamp(),
    });

    for (let i = 0; i < storedQuestions.length; i += FIRESTORE_BATCH_LIMIT) {
      const batch = writeBatch(db);
      const chunk = storedQuestions.slice(i, i + FIRESTORE_BATCH_LIMIT);
      for (const q of chunk) {
        const qDocRef = doc(db, 'question_banks', bankId, 'questions', q.id);
        batch.set(qDocRef, {
          ...q,
          createdAtServer: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    firestoreSynced = true;
  } catch (err) {
    if (!rtdbSynced) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Images uploaded to Storage, but saving question bank documents failed: ${msg}`);
    }
    console.info('[Prepskm] Firestore write skipped (quota/offline); RTDB mirror saved all questions.');
  }

  onProgress?.({
    phase: 'done',
    uploadedImages,
    totalImages,
    retriedCount,
    writtenDocs: storedQuestions.length,
    totalDocs: storedQuestions.length,
    currentItem: `${bundle.chapter} (${storedQuestions.length} questions live)`,
    percent: 100,
  });

  dispatchQuestionBanksUpdated();

  return {
    bankMeta,
    questions: storedQuestions,
    firestoreSynced,
    rtdbSynced,
    retriedCount,
  };
}

export async function deleteStoredQuestionBank(bankId: string): Promise<void> {
  const key = sanitizeRtdbKey(bankId);
  if (rtdb) {
    try {
      await Promise.allSettled([
        rtdbRemove(rtdbRef(rtdb, `${RTDB_BANKS_PATH}/${key}`)),
        rtdbRemove(rtdbRef(rtdb, `${RTDB_BANK_QUESTIONS_PATH}/${key}`)),
      ]);
    } catch {
      // ignore
    }
  }

  try {
    const qSnap = await getDocs(collection(db, 'question_banks', bankId, 'questions'));
    for (let i = 0; i < qSnap.docs.length; i += FIRESTORE_BATCH_LIMIT) {
      const batch = writeBatch(db);
      qSnap.docs.slice(i, i + FIRESTORE_BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'question_banks', bankId));
  } catch {
    // ignore if Firestore quota exceeded
  }

  dispatchQuestionBanksUpdated();
}

/**
 * Generates crisp inline SVG data URLs for the built-in Guest-safe Starter Showcase Bank
 * so students and guests can test SCQ, MCQ (partial marking), NUMERICAL (range), and AR
 * immediately before or alongside admin-uploaded ZIP bundles.
 */
function makeCropSvgDataUrl(params: {
  badge: string;
  accent: string;
  title: string;
  lines: string[];
  footer: string;
}): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lineNodes = params.lines
    .map(
      (line, idx) =>
        `<text x="36" y="${128 + idx * 32}" font-family="system-ui, -apple-system, sans-serif" font-size="18" fill="#1E293B">${esc(line)}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="420" viewBox="0 0 760 420">
    <rect width="760" height="420" rx="14" fill="#FFFFFF"/>
    <rect x="0" y="0" width="760" height="58" rx="14" fill="${params.accent}"/>
    <rect x="0" y="42" width="760" height="16" fill="${params.accent}"/>
    <text x="28" y="37" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">${esc(params.badge)}</text>
    <text x="36" y="92" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="#0F172A">${esc(params.title)}</text>
    ${lineNodes}
    <line x1="36" y1="368" x2="724" y2="368" stroke="#E2E8F0" stroke-width="1.5"/>
    <text x="36" y="396" font-family="monospace" font-size="13" fill="#64748B">${esc(params.footer)}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getBuiltInShowcaseQuestionBank(): {
  banks: StoredQuestionBankMeta[];
  questions: StoredBankQuestion[];
} {
  const bankId = 'sample-jee27-units-dimensions-v2';
  const createdAt = '2026-12-10T00:00:00.000Z';

  const rawItems: Array<{
    id: string;
    type: StoredBankQuestion['type'];
    subject: string;
    chapter: string;
    topic: string;
    difficulty: StoredBankQuestion['difficulty'];
    answer: string | string[];
    answerRange?: { min: number; max: number };
    marks: StoredBankQuestion['marks'];
    qLines: string[];
    solLines: string[];
  }> = [
    {
      id: 'Q0001',
      type: 'SCQ',
      subject: 'Physics',
      chapter: 'Units and Dimensions',
      topic: 'Vernier Calipers',
      difficulty: 'HARD',
      answer: 'B',
      marks: { correct: 4, wrong: -1 },
      qLines: [
        'In a Vernier calipers, N divisions of the Vernier scale coincide',
        'with (N - 1) divisions of the main scale (1 MSD = 1 mm).',
        'If 10 VSD = 9 MSD and main scale reads 2.4 cm with 6th VSD',
        'coinciding, what is the measured diameter (zero error = 0)?',
        '(A) 2.40 cm   (B) 2.46 cm   (C) 2.52 cm   (D) 2.34 cm',
      ],
      solLines: [
        'Answer Key: (B) 2.46 cm',
        'Step 1: Least Count LC = 1 MSD - 1 VSD = 1 - 0.9 = 0.1 mm = 0.01 cm.',
        'Step 2: Reading = MSR + (VSR x LC) = 2.4 cm + (6 x 0.01 cm).',
        'Step 3: Measured diameter = 2.46 cm.',
        'Concept Tip: Always check sign of zero error before subtracting.',
      ],
    },
    {
      id: 'Q0002',
      type: 'MCQ',
      subject: 'Physics',
      chapter: 'Units and Dimensions',
      topic: 'Dimensional Formulas & SI Units',
      difficulty: 'HARD',
      answer: ['A', 'C'],
      marks: { correct: 4, wrong: -2, partial: 1 },
      qLines: [
        'Select ALL pairs of physical quantities that share identical',
        'dimensional formulas (JEE Advanced Multi-Correct: +4 / -2, +1 partial):',
        '(A) Torque and Work / Energy',
        '(B) Angular Momentum and Linear Momentum',
        '(C) Pressure and Energy Density (Energy per unit volume)',
        '(D) Surface Tension and Energy',
      ],
      solLines: [
        'Answer Key: (A) and (C)',
        '(A) [Torque] = [Work] = [M L^2 T^-2] -> Identical.',
        '(B) [L] = [M L^2 T^-1] != [p] = [M L T^-1].',
        '(C) [Pressure] = [Energy / Volume] = [M L^-1 T^-2] -> Identical.',
        '(D) [Surface Tension] = [M T^-2] != [Energy] = [M L^2 T^-2].',
      ],
    },
    {
      id: 'Q0003',
      type: 'NUMERICAL',
      subject: 'Physics',
      chapter: 'Units and Dimensions',
      topic: 'Percentage Error Analysis',
      difficulty: 'MEDIUM',
      answer: '13',
      answerRange: { min: 12.9, max: 13.1 },
      marks: { correct: 4, wrong: -1 },
      qLines: [
        'A physical quantity P is related to four observables a, b, c, d as:',
        'P = (a^3 * b^2) / (sqrt(c) * d).',
        'The percentage errors of measurement in a, b, c, and d are',
        '1%, 3%, 4%, and 2% respectively.',
        'Find the maximum percentage error in quantity P (enter integer/decimal).',
      ],
      solLines: [
        'Answer Key: 13% (Accepted tolerance: 12.9 to 13.1)',
        'Step 1: (dP/P)% = 3(da/a)% + 2(db/b)% + (1/2)(dc/c)% + (dd/d)%',
        'Step 2: = 3(1%) + 2(3%) + 0.5(4%) + 1(2%)',
        'Step 3: = 3% + 6% + 2% + 2% = 13%.',
        'Tip: Errors ALWAYS add up regardless of numerator/denominator.',
      ],
    },
    {
      id: 'Q0004',
      type: 'AR',
      subject: 'Physics',
      chapter: 'Units and Dimensions',
      topic: 'Significant Figures',
      difficulty: 'EASY',
      answer: 'A',
      marks: { correct: 4, wrong: -1 },
      qLines: [
        'Assertion (A): Trailing zeros after a decimal point are significant.',
        'Reason (R): They indicate the precision / least count of the instrument.',
        '(A) Both A & R are true and R is the correct explanation of A',
        '(B) Both A & R are true but R is NOT the correct explanation of A',
        '(C) A is true, R is false    (D) A is false, R is true',
      ],
      solLines: [
        'Answer Key: (A)',
        'Explanation: For example, 2.50 cm has 3 significant figures while',
        '2.5 cm has 2 significant figures because 2.50 cm was measured with',
        'a higher-precision instrument (least count 0.01 cm).',
        'Therefore both Assertion and Reason are true and R explains A.',
      ],
    },
    {
      id: 'Q0005',
      type: 'SCQ',
      subject: 'Chemistry',
      chapter: 'Some Basic Concepts of Chemistry',
      topic: 'Mole Concept & Limiting Reagent',
      difficulty: 'MEDIUM',
      answer: 'C',
      marks: { correct: 4, wrong: -1 },
      qLines: [
        'When 10 g of H2 reacts with 64 g of O2 to form water:',
        '2 H2(g) + O2(g) -> 2 H2O(l)',
        'How many moles of H2O are produced?',
        '(A) 2 mol   (B) 3 mol   (C) 4 mol   (D) 5 mol',
      ],
      solLines: [
        'Answer Key: (C) 4 mol',
        'Moles of H2 = 10 / 2 = 5 mol; Moles of O2 = 64 / 32 = 2 mol.',
        '1 mol O2 reacts with 2 mol H2 -> 2 mol O2 needs 4 mol H2.',
        'Hence O2 is the limiting reagent -> produces 2 x 2 = 4 mol H2O.',
      ],
    },
    {
      id: 'Q0006',
      type: 'NUMERICAL',
      subject: 'Mathematics',
      chapter: 'Quadratic Equations',
      topic: 'Nature of Roots & Vieta Relations',
      difficulty: 'EASY',
      answer: '7',
      answerRange: { min: 7, max: 7 },
      marks: { correct: 4, wrong: -1 },
      qLines: [
        'If alpha and beta are the roots of x^2 - 3x + 1 = 0,',
        'find the exact value of (alpha^2 + beta^2).',
        'Enter your numerical answer in the box below.',
      ],
      solLines: [
        'Answer Key: 7',
        'By Vieta formulas: alpha + beta = 3 and alpha * beta = 1.',
        'alpha^2 + beta^2 = (alpha + beta)^2 - 2(alpha * beta)',
        '= 3^2 - 2(1) = 9 - 2 = 7.',
      ],
    },
    {
      id: 'Q0007',
      type: 'SCQ',
      subject: 'Physics',
      chapter: 'Motion in a Straight Line (1D)',
      topic: 'Kinematics Graphs & Equations',
      difficulty: 'MEDIUM',
      answer: 'C',
      marks: { correct: 4, wrong: -1 },
      qLines: [
        'A particle starts from rest with uniform acceleration a = 4 m/s^2.',
        'What distance does it travel during the 3rd second of its motion?',
        '(A) 6 m   (B) 8 m   (C) 10 m   (D) 18 m',
      ],
      solLines: [
        'Answer Key: (C) 10 m',
        'Using s_n = u + (a / 2) * (2n - 1) with u = 0, a = 4 m/s^2, n = 3:',
        's_3 = 0 + (4 / 2) * (2 * 3 - 1) = 2 * 5 = 10 m.',
      ],
    },
  ];

  const questions: StoredBankQuestion[] = rawItems.map((item) => ({
    id: item.id,
    bankId,
    subject: item.subject,
    chapter: item.chapter,
    topic: item.topic,
    difficulty: item.difficulty,
    type: item.type,
    answer: item.answer,
    ...(item.answerRange ? { answerRange: item.answerRange } : {}),
    marks: item.marks,
    questionUrl: makeCropSvgDataUrl({
      badge: `${item.id}  ·  ${item.type}  ·  ${item.difficulty}  ·  +${item.marks.correct} / ${item.marks.wrong}`,
      accent: '#1D4ED8',
      title: `${item.subject} — ${item.topic}`,
      lines: item.qLines,
      footer: `Prepskm Universal Bundle v2.0  |  Question Crop (${item.id}_q.webp)`,
    }),
    solutionUrl: makeCropSvgDataUrl({
      badge: `${item.id}  ·  STEP-BY-STEP SOLUTION`,
      accent: '#059669',
      title: `${item.chapter} — Official Solution`,
      lines: item.solLines,
      footer: `Prepskm Universal Bundle v2.0  |  Solution Crop (${item.id}_sol.webp)`,
    }),
    targets: ['STORAGE', 'DPP', 'MOCK'],
    createdAt,
    exam: 'JEE Main 2027',
  }));

  const bankMeta: StoredQuestionBankMeta = {
    bankId,
    schemaVersion: '2.0',
    subject: 'Physics',
    subjectSlug: 'physics',
    chapter: 'Units and Dimensions (Starter Showcase)',
    chapters: Array.from(new Set(questions.map((q) => q.chapter))),
    chapterSlug: 'units-and-dimensions',
    exam: 'JEE Main 2027',
    targets: ['STORAGE', 'DPP', 'MOCK'],
    totalQuestions: questions.length,
    typeCounts: { SCQ: 3, MCQ: 1, NUMERICAL: 2, AR: 1 },
    difficultyCounts: { EASY: 2, MEDIUM: 3, HARD: 2 },
    topics: Array.from(new Set(questions.map((q) => q.topic))),
    createdAt,
    isSample: true,
  };

  return { banks: [bankMeta], questions };
}

/**
 * Loads all imported Question Banks & Questions from Firebase RTDB + Firestore,
 * falling back cleanly to the Guest-safe Starter Showcase Bank when no cloud bundles exist yet.
 */
export async function fetchStoredQuestionBanksAndQuestions(): Promise<{
  banks: StoredQuestionBankMeta[];
  questions: StoredBankQuestion[];
  usingStarterFallback: boolean;
}> {
  const bankMap = new Map<string, StoredQuestionBankMeta>();
  const questionMap = new Map<string, StoredBankQuestion>();

  // 1. Read from Realtime Database mirror (fast, public read, quota-resilient)
  if (rtdb) {
    try {
      const [banksSnap, qSnap] = await Promise.all([
        rtdbGet(rtdbRef(rtdb, RTDB_BANKS_PATH)),
        rtdbGet(rtdbRef(rtdb, RTDB_BANK_QUESTIONS_PATH)),
      ]);

      const banksObj = banksSnap.val() as Record<string, StoredQuestionBankMeta> | null;
      if (banksObj && typeof banksObj === 'object') {
        Object.values(banksObj).forEach((b) => {
          if (b && b.bankId) bankMap.set(b.bankId, b);
        });
      }

      const qByBankObj = qSnap.val() as Record<string, Record<string, StoredBankQuestion>> | null;
      if (qByBankObj && typeof qByBankObj === 'object') {
        Object.values(qByBankObj).forEach((bankQuestions) => {
          if (!bankQuestions || typeof bankQuestions !== 'object') return;
          Object.values(bankQuestions).forEach((q) => {
            if (q && q.id && q.bankId && q.questionUrl) {
              questionMap.set(`${q.bankId}:${q.id}`, q);
            }
          });
        });
      }
    } catch (err) {
      console.warn('[Prepskm] RTDB question bank read skipped:', err);
    }
  }

  // 2. Also attempt Firestore read if RTDB had 0 banks (supports bundles written directly to Firestore)
  if (bankMap.size === 0) {
    try {
      const banksSnap = await getDocs(collection(db, 'question_banks'));
      for (const bDoc of banksSnap.docs) {
        const bData = bDoc.data() as StoredQuestionBankMeta;
        if (!bData) continue;
        const resolvedId = bData.bankId || bDoc.id;
        bankMap.set(resolvedId, { ...bData, bankId: resolvedId });
        const qSnap = await getDocs(collection(db, 'question_banks', bDoc.id, 'questions'));
        qSnap.docs.forEach((qd) => {
          const qData = qd.data() as StoredBankQuestion;
          if (qData && qData.questionUrl) {
            const qId = qData.id || qd.id;
            questionMap.set(`${resolvedId}:${qId}`, { ...qData, id: qId, bankId: resolvedId });
          }
        });
      }
    } catch {
      // Firestore quota or offline — gracefully fall through
    }
  }

  if (bankMap.size === 0) {
    const starter = getBuiltInShowcaseQuestionBank();
    return {
      banks: starter.banks,
      questions: starter.questions,
      usingStarterFallback: true,
    };
  }

  const banks = Array.from(bankMap.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const questions = Array.from(questionMap.values());

  return {
    banks,
    questions,
    usingStarterFallback: false,
  };
}

/**
 * Generates a downloadable v2.0 sample `.zip` bundle in the browser using canvas->WebP
 * so the Admin can immediately test or inspect the exact ZIP schema (`questions.json` + `images/*.webp`).
 */
export async function createSampleV2BundleZipBlob(): Promise<Blob> {
  const zip = new JSZip();
  const showcase = getBuiltInShowcaseQuestionBank();
  const sampleQs = showcase.questions.slice(0, 4);

  const manifest: QuestionBankBundle = {
    schemaVersion: '2.0',
    chapter: 'Units and Dimensions',
    subject: 'Physics',
    exam: 'JEE Main 2027',
    targets: ['STORAGE', 'DPP', 'MOCK'],
    totalQuestions: sampleQs.length,
    questions: sampleQs.map((q) => ({
      id: q.id,
      type: q.type,
      topic: q.topic,
      difficulty: q.difficulty,
      answer: q.answer,
      ...(q.answerRange ? { answerRange: q.answerRange } : {}),
      marks: q.marks,
      questionImage: `images/${q.id}_q.webp`,
      solutionImage: `images/${q.id}_sol.webp`,
    })),
  };

  zip.file('questions.json', JSON.stringify(manifest, null, 2));

  const renderSvgUrlToWebpBlob = async (dataUrl: string): Promise<Blob> => {
    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to render sample image'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.9)
    );
    return blob || new Blob([dataUrl], { type: 'image/webp' });
  };

  for (const q of sampleQs) {
    const qBlob = await renderSvgUrlToWebpBlob(q.questionUrl);
    const solBlob = await renderSvgUrlToWebpBlob(q.solutionUrl);
    zip.file(`images/${q.id}_q.webp`, qBlob);
    zip.file(`images/${q.id}_sol.webp`, solBlob);
  }

  return zip.generateAsync({ type: 'blob' });
}
