import type { DifficultyLevel, NormalizedRect } from './types';

export interface AiExtractedQuestionItem {
  qId: string;
  topic: string;
  difficulty: DifficultyLevel;
  answer: string;
  bbox?: NormalizedRect;
}

export interface AiPageExtractionResult {
  chapterName: string;
  subject: string;
  exam: string;
  questions: AiExtractedQuestionItem[];
  provider?: string;
}

/**
 * Pure normalizer converting /api/preps-ai JSON (with 0-1000 [ymin, xmin, ymax, xmax] bboxes)
 * into clean normalized [0..1] { x, y, width, height } rectangles.
 */
export function parseAiExtractionResponse(
  raw: unknown,
  fallbackStartIndex: number = 1
): AiPageExtractionResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const root =
    obj.extraction && typeof obj.extraction === 'object'
      ? (obj.extraction as Record<string, unknown>)
      : obj;

  const rawQuestions = Array.isArray(root.questions) ? root.questions : [];
  const questions: AiExtractedQuestionItem[] = [];

  rawQuestions.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const q = item as Record<string, unknown>;
    const qId = String(q.qId || q.id || `Q${String(fallbackStartIndex + idx).padStart(3, '0')}`).trim();
    const topic = String(q.topic || 'General').trim() || 'General';
    const diffRaw = String(q.difficulty || 'MEDIUM').toUpperCase();
    const difficulty: DifficultyLevel = diffRaw.includes('EASY')
      ? 'EASY'
      : diffRaw.includes('HARD') || diffRaw.includes('TOUGH')
        ? 'HARD'
        : 'MEDIUM';
    const answer = String(q.answer ?? '')
      .replace(/[()]/g, '')
      .trim()
      .toUpperCase();

    let bbox: NormalizedRect | undefined;
    if (Array.isArray(q.bbox) && q.bbox.length === 4) {
      const [ymin, xmin, ymax, xmax] = q.bbox.map((v) => Number(v));
      if (
        Number.isFinite(ymin) &&
        Number.isFinite(xmin) &&
        Number.isFinite(ymax) &&
        Number.isFinite(xmax)
      ) {
        const y0 = Math.max(0, Math.min(1, ymin / 1000));
        const x0 = Math.max(0, Math.min(1, xmin / 1000));
        const y1 = Math.max(0, Math.min(1, ymax / 1000));
        const x1 = Math.max(0, Math.min(1, xmax / 1000));
        const width = Math.max(0.08, x1 - x0);
        const height = Math.max(0.05, y1 - y0);
        if (x1 > x0 && y1 > y0) {
          bbox = {
            x: Number(x0.toFixed(4)),
            y: Number(y0.toFixed(4)),
            width: Number(Math.min(1 - x0, width).toFixed(4)),
            height: Number(Math.min(1 - y0, height).toFixed(4)),
          };
        }
      }
    }

    questions.push({
      qId,
      topic,
      difficulty,
      answer,
      ...(bbox ? { bbox } : {}),
    });
  });

  return {
    chapterName: String(root.chapterName || root.chapter || '').trim(),
    subject: String(root.subject || '').trim(),
    exam: String(root.exam || '').trim(),
    questions,
    provider: typeof obj.provider === 'string' ? obj.provider : undefined,
  };
}

/**
 * Downscales a rendered PDF page canvas into a compact JPEG/WebP base64 payload (<400KB)
 * for fast /api/preps-ai vision fallback, immediately releasing temporary canvas memory.
 */
export function compressCanvasForAiVision(
  sourceCanvas: HTMLCanvasElement,
  maxDimension: number = 1100
): { imageBase64: string; mimeType: 'image/webp' | 'image/jpeg' } {
  const ratio = Math.min(1, maxDimension / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(1, Math.round(sourceCanvas.width * ratio));
  const h = Math.max(1, Math.round(sourceCanvas.height * ratio));

  const temp = document.createElement('canvas');
  temp.width = w;
  temp.height = h;
  const ctx = temp.getContext('2d');
  if (!ctx) {
    throw new Error('Could not prepare compressed page preview for AI Vision.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let dataUrl = temp.toDataURL('image/webp', 0.78);
  if (!dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/jpeg';
    dataUrl = temp.toDataURL('image/jpeg', 0.78);
  }
  if (dataUrl.length > 520_000) {
    mimeType = 'image/jpeg';
    dataUrl = temp.toDataURL('image/jpeg', 0.62);
  }

  temp.width = 0;
  temp.height = 0;

  const base64 = dataUrl.split(',')[1] ?? '';
  return { imageBase64: base64, mimeType };
}

/**
 * Calls Prepskm's existing /api/preps-ai endpoint in `pdf-crop-extract` mode to:
 * 1) Detect question bounding boxes & metadata on scanned/image-only pages, OR
 * 2) Infer Chapter Name, Subject, and Exam from sample extracted text when headers are missing.
 */
export async function extractWithPrepsAiFallback(params: {
  canvas?: HTMLCanvasElement;
  sampleText?: string;
  pageNumber: number;
  fallbackStartIndex?: number;
}): Promise<AiPageExtractionResult> {
  const payload: Record<string, unknown> = {
    mode: 'pdf-crop-extract',
    pageNumber: params.pageNumber,
  };

  if (params.canvas) {
    const compressed = compressCanvasForAiVision(params.canvas);
    payload.imageBase64 = compressed.imageBase64;
    payload.mimeType = compressed.mimeType;
  }

  if (params.sampleText?.trim()) {
    payload.sampleText = params.sampleText.trim().slice(0, 8000);
  }

  const response = await fetch('/api/preps-ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = (await response.json()) as {
    ok?: boolean;
    error?: string;
    provider?: string;
    extraction?: unknown;
  };

  if (!response.ok || !json.ok || !json.extraction) {
    throw new Error(json.error || 'Preps AI Vision fallback could not parse this page.');
  }

  return parseAiExtractionResponse(json, params.fallbackStartIndex ?? 1);
}
