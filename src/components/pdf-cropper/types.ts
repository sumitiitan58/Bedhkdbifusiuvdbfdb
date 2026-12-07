export type CropMode = 'question-only' | 'solution-only' | 'both' | 'full-card';

export type DetectionMode = 'auto' | 'vector' | 'ai-vision';

export type RenderScale = 1.5 | 2 | 3;

export type ExportImageFormat = 'webp' | 'png';

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type BankDestination = 'dpp' | 'cbt-mock';

/**
 * Normalized bounding box in [0..1] page space (origin at top-left).
 */
export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DocumentMetadata {
  chapter: string;
  subject: string;
  exam: string;
  classLabel: string;
  headerFound: boolean;
}

export interface PageTextToken {
  text: string;
  normX: number;
  normY: number;
  normWidth: number;
  normHeight: number;
  fontSize: number;
}

export interface CroppedQuestionCard {
  uid: string;
  id: string;
  pageNumber: number;
  chapter: string;
  subject: string;
  exam: string;
  topic: string;
  difficulty: DifficultyLevel;
  answer: string;
  bbox: NormalizedRect;
  /** Vertical split divider position within bbox (0.30..0.75, default ~0.52). */
  splitRatio: number;
  detectionSource: 'vector' | 'ai-vision' | 'manual';
  confidence: ConfidenceLevel;
  flagged: boolean;
  flagReason?: string;
  rawText?: string;
  questionBlob?: Blob;
  questionUrl?: string;
  solutionBlob?: Blob;
  solutionUrl?: string;
  fullCardBlob?: Blob;
  fullCardUrl?: string;
}

export interface ExportedQuestionEntry {
  id: string;
  topic: string;
  difficulty: DifficultyLevel;
  answer: string;
  questionImage?: string;
  solutionImage?: string;
  fullImage?: string;
}

export interface QuestionBankManifest {
  chapter: string;
  subject: string;
  exam: string;
  totalQuestions: number;
  questions: ExportedQuestionEntry[];
}

export interface QuestionBankBundle {
  manifest: QuestionBankManifest;
  cropMode: CropMode;
  imageFormat: ExportImageFormat;
  cards: CroppedQuestionCard[];
  destination: BankDestination;
  cohortId: string;
  title: string;
}

export interface PublishToBankResult {
  ok: boolean;
  testId?: string;
  message: string;
}

export type OnPublishToBankHandler = (
  bundle: QuestionBankBundle
) => Promise<PublishToBankResult>;

export interface ProcessingProgress {
  phase: 'idle' | 'loading' | 'rendering' | 'ai-fallback' | 'cropping' | 'done' | 'error';
  currentPage: number;
  totalPages: number;
  detectedCount: number;
  message: string;
}
