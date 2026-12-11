export type ZipImportJobStatus =
  | 'queued'
  | 'validating'
  | 'ready'
  | 'uploading'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ZipImportJobSummaryLike {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  status: ZipImportJobStatus;
  progressPercent?: number;
  totalQuestions?: number;
}

export interface ZipImportQueueSummary {
  total: number;
  queued: number;
  validating: number;
  ready: number;
  uploading: number;
  completed: number;
  failed: number;
  cancelled: number;
  activeCount: number;
  isWorking: boolean;
  totalQuestions: number;
  completedQuestions: number;
  overallPercent: number;
}

export function computeItemProgressPercent(
  status: ZipImportJobStatus,
  uploadPercent?: number
): number {
  switch (status) {
    case 'completed':
      return 100;
    case 'uploading': {
      const clamped = Math.max(0, Math.min(100, Math.round(uploadPercent ?? 0)));
      // Keep 5% baseline once upload begins so progress bars show immediate motion
      return Math.max(5, clamped);
    }
    case 'validating':
      return 4;
    case 'ready':
    case 'queued':
    case 'failed':
    case 'cancelled':
    default:
      return 0;
  }
}

export function summarizeZipImportQueue(
  items: readonly ZipImportJobSummaryLike[]
): ZipImportQueueSummary {
  let queued = 0;
  let validating = 0;
  let ready = 0;
  let uploading = 0;
  let completed = 0;
  let failed = 0;
  let cancelled = 0;
  let totalQuestions = 0;
  let completedQuestions = 0;
  let progressSum = 0;
  let progressTrackedCount = 0;

  for (const item of items) {
    const qCount = Math.max(0, Number(item.totalQuestions) || 0);
    switch (item.status) {
      case 'queued':
        queued += 1;
        progressTrackedCount += 1;
        break;
      case 'validating':
        validating += 1;
        progressTrackedCount += 1;
        progressSum += computeItemProgressPercent(item.status, item.progressPercent);
        break;
      case 'ready':
        ready += 1;
        totalQuestions += qCount;
        progressTrackedCount += 1;
        break;
      case 'uploading':
        uploading += 1;
        totalQuestions += qCount;
        progressTrackedCount += 1;
        progressSum += computeItemProgressPercent(item.status, item.progressPercent);
        break;
      case 'completed':
        completed += 1;
        totalQuestions += qCount;
        completedQuestions += qCount;
        progressTrackedCount += 1;
        progressSum += 100;
        break;
      case 'failed':
        failed += 1;
        totalQuestions += qCount;
        break;
      case 'cancelled':
        cancelled += 1;
        totalQuestions += qCount;
        break;
    }
  }

  const activeCount = queued + validating + uploading;
  const isWorking = activeCount > 0;
  const overallPercent =
    progressTrackedCount > 0
      ? Math.max(0, Math.min(100, Math.round(progressSum / progressTrackedCount)))
      : completed > 0
        ? 100
        : 0;

  return {
    total: items.length,
    queued,
    validating,
    ready,
    uploading,
    completed,
    failed,
    cancelled,
    activeCount,
    isWorking,
    totalQuestions,
    completedQuestions,
    overallPercent,
  };
}

export function isDuplicateZipFile(
  existing: readonly Pick<ZipImportJobSummaryLike, 'fileName' | 'fileSizeBytes' | 'status'>[],
  candidate: { name: string; size: number }
): boolean {
  const normalizedName = candidate.name.trim().toLowerCase();
  return existing.some(
    (item) =>
      item.status !== 'failed' &&
      item.status !== 'cancelled' &&
      item.fileName.trim().toLowerCase() === normalizedName &&
      item.fileSizeBytes === candidate.size
  );
}

export function pickNextUploadableJobId(
  items: readonly Pick<ZipImportJobSummaryLike, 'id' | 'status'>[]
): string | null {
  const next = items.find((item) => item.status === 'ready');
  return next ? next.id : null;
}

export function formatZipBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
