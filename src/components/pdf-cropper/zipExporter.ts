import JSZip from 'jszip';
import type {
  CropMode,
  CroppedQuestionCard,
  DocumentMetadata,
  ExportImageFormat,
  ExportedQuestionEntry,
  QuestionBankManifest,
} from './types';

export function slugifyChapterForZip(chapter: string): string {
  const cleaned = chapter
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'Prepskm_Chapter';
}

export function sanitizeQuestionIdForFile(qId: string, index: number): string {
  const clean = qId.trim().replace(/[^a-zA-Z0-9_-]+/g, '');
  return clean || `Q${String(index + 1).padStart(3, '0')}`;
}

/**
 * Builds the exact `questions.json` manifest schema for ZIP export & Prepskm Bank publishing.
 */
export function buildQuestionsManifest(
  meta: Pick<DocumentMetadata, 'chapter' | 'subject' | 'exam'>,
  cards: CroppedQuestionCard[],
  cropMode: CropMode,
  format: ExportImageFormat = 'webp'
): QuestionBankManifest {
  const ext = format === 'png' ? 'png' : 'webp';

  const questions: ExportedQuestionEntry[] = cards.map((card, index) => {
    const safeId = sanitizeQuestionIdForFile(card.id, index);
    const entry: ExportedQuestionEntry = {
      id: safeId,
      topic: card.topic.trim() || 'General',
      difficulty: card.difficulty,
      answer: card.answer.trim(),
    };

    if (cropMode === 'both') {
      entry.questionImage = `images/${safeId}_q.${ext}`;
      entry.solutionImage = `images/${safeId}_sol.${ext}`;
    } else if (cropMode === 'question-only') {
      entry.questionImage = `images/${safeId}.${ext}`;
    } else if (cropMode === 'solution-only') {
      entry.solutionImage = `images/${safeId}_sol.${ext}`;
    } else {
      entry.questionImage = `images/${safeId}.${ext}`;
    }

    return entry;
  });

  return {
    chapter: meta.chapter.trim() || 'Untitled Chapter',
    subject: meta.subject.trim() || 'Physics',
    exam: meta.exam.trim() || 'JEE Main 2027',
    totalQuestions: questions.length,
    questions,
  };
}

/**
 * Packages all cropped image blobs into `/images/` plus root `questions.json` inside a ZIP archive.
 */
export async function buildQuestionsZipBundle(params: {
  meta: Pick<DocumentMetadata, 'chapter' | 'subject' | 'exam'>;
  cards: CroppedQuestionCard[];
  cropMode: CropMode;
  format: ExportImageFormat;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; fileName: string; manifest: QuestionBankManifest }> {
  const { meta, cards, cropMode, format, onProgress } = params;
  const ext = format === 'png' ? 'png' : 'webp';
  const manifest = buildQuestionsManifest(meta, cards, cropMode, format);

  const zip = new JSZip();
  zip.file('questions.json', JSON.stringify(manifest, null, 2));

  const imagesFolder = zip.folder('images');
  if (imagesFolder) {
    cards.forEach((card, index) => {
      const safeId = sanitizeQuestionIdForFile(card.id, index);
      if (cropMode === 'both') {
        if (card.questionBlob) imagesFolder.file(`${safeId}_q.${ext}`, card.questionBlob);
        if (card.solutionBlob) imagesFolder.file(`${safeId}_sol.${ext}`, card.solutionBlob);
      } else if (cropMode === 'question-only') {
        if (card.questionBlob) imagesFolder.file(`${safeId}.${ext}`, card.questionBlob);
      } else if (cropMode === 'solution-only') {
        if (card.solutionBlob) imagesFolder.file(`${safeId}_sol.${ext}`, card.solutionBlob);
      } else {
        if (card.fullCardBlob) imagesFolder.file(`${safeId}.${ext}`, card.fullCardBlob);
      }
    });
  }

  const blob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (metadata) => {
      onProgress?.(Math.round(metadata.percent));
    }
  );

  const fileName = `${slugifyChapterForZip(manifest.chapter)}_Questions_Bundle.zip`;
  return { blob, fileName, manifest };
}

export async function downloadQuestionsZipBundle(params: {
  meta: Pick<DocumentMetadata, 'chapter' | 'subject' | 'exam'>;
  cards: CroppedQuestionCard[];
  cropMode: CropMode;
  format: ExportImageFormat;
  onProgress?: (percent: number) => void;
}): Promise<{ fileName: string; manifest: QuestionBankManifest }> {
  const { blob, fileName, manifest } = await buildQuestionsZipBundle(params);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { fileName, manifest };
}
