import { auth } from '../firebase/config';

export const DEFAULT_CLIENT_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MB (safe below serverless 413 limits)
export const MAX_CLIENT_CHUNK_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ClientSignedChunkTarget {
  partIndex: number;
  startByte: number;
  endByte: number;
  contentLength: number;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAtIso: string;
  provider: 'gcs-v4' | 'signed-local-stream';
}

export interface ClientExtractedAsset {
  assetId: string;
  fileName: string;
  relativePath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number;
  validPdf: boolean;
  downloadUrl: string;
}

export type ClientIngestionJobStatus =
  | 'queued'
  | 'downloading'
  | 'unpacking'
  | 'analyzing'
  | 'completed'
  | 'failed';

export interface ClientIngestionJob {
  jobId: string;
  uploadId: string;
  sourceAssetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  provider: 'gcs-v4' | 'signed-local-stream';
  pubsubTopic: string;
  pubsubMessageId?: string;
  adminEmail: string;
  metadata: Record<string, string>;
  status: ClientIngestionJobStatus;
  stageMessage: string;
  progressPercent: number;
  attempts: number;
  maxRetries: number;
  createdAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
  error?: string;
  extractedAssets: ClientExtractedAsset[];
}

export interface IngestionWorkerStats {
  activeWorkers: number;
  maxConcurrency: number;
  queueDepth: number;
  totalJobs: number;
  completedCount: number;
  failedCount: number;
  storageProvider: 'gcs-v4' | 'signed-local-stream';
  pubsubMode: 'cloud-pubsub' | 'in-process-event-bus';
}

export interface ChunkedUploadProgress {
  phase: 'presigning' | 'streaming-chunks' | 'finalizing' | 'worker-processing' | 'completed';
  uploadedBytes: number;
  totalBytes: number;
  completedChunks: number;
  totalChunks: number;
  percent: number;
  provider?: 'gcs-v4' | 'signed-local-stream';
  jobId?: string;
  stageMessage: string;
}

export interface ChunkedUploadResult {
  uploadId: string;
  jobId: string;
  provider: 'gcs-v4' | 'signed-local-stream';
  assetUrl: string;
  job: ClientIngestionJob;
  extractedAssets: ClientExtractedAsset[];
}

function getApiBase(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  return configured ? configured.replace(/\/+$/, '') : '';
}

export async function getFreshAdminIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Admin sign-in session expired. Please sign in with your Admin Gmail account.');
  }
  return user.getIdToken();
}

async function putChunkWithRetry(
  url: string,
  headers: Record<string, string>,
  slice: Blob,
  maxAttempts = 3
): Promise<void> {
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          ...headers,
          'Content-Type': headers['Content-Type'] || 'application/octet-stream',
        },
        body: slice,
      });
      if (res.ok) return;

      let errMsg = `Chunk PUT failed with HTTP ${res.status}`;
      try {
        const j = (await res.json()) as { error?: string };
        if (j?.error) errMsg = j.error;
      } catch {
        // non-JSON response (e.g. GCS XML)
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(errMsg);
      }
      lastError = new Error(errMsg);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Network error during chunk upload');
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }
  throw lastError ?? new Error('Chunk upload failed after retries.');
}

/**
 * Phase 1 + Phase 2 Client Pipeline:
 * 1. Requests 15-minute pre-signed 5MB–10MB chunk URLs from /api/ingestion/presign.
 * 2. Slices the file client-side and streams chunks via PUT directly to GCS / signed chunk endpoint.
 * 3. Calls /api/ingestion/complete (202 Accepted) to publish gcs.object.finalized to the worker queue.
 * 4. Optionally polls /api/ingestion/jobs/:jobId until the background worker completes unpacking & verification.
 */
export async function uploadFileInChunksViaPresignedUrl(params: {
  file: File | Blob;
  fileName: string;
  mimeType?: string;
  objectPrefix?: string;
  chunkSizeBytes?: number;
  metadata?: Record<string, string>;
  idToken?: string;
  waitForWorker?: boolean;
  onProgress?: (progress: ChunkedUploadProgress) => void;
}): Promise<ChunkedUploadResult> {
  const apiBase = getApiBase();
  const idToken = params.idToken ?? (await getFreshAdminIdToken());
  const totalBytes = params.file.size;
  const mimeType =
    params.mimeType ||
    (params.file instanceof File && params.file.type) ||
    (params.fileName.toLowerCase().endsWith('.zip') ? 'application/zip' : 'application/pdf');
  const chunkSizeBytes = Math.max(
    DEFAULT_CLIENT_CHUNK_BYTES,
    Math.min(MAX_CLIENT_CHUNK_BYTES, params.chunkSizeBytes ?? DEFAULT_CLIENT_CHUNK_BYTES)
  );

  params.onProgress?.({
    phase: 'presigning',
    uploadedBytes: 0,
    totalBytes,
    completedChunks: 0,
    totalChunks: Math.max(1, Math.ceil(totalBytes / chunkSizeBytes)),
    percent: 2,
    stageMessage: 'Authenticating admin & generating 15-min pre-signed chunk URLs...',
  });

  // Step 1: Request Pre-Signed Chunk Targets
  const presignRes = await fetch(`${apiBase}/api/ingestion/presign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fileName: params.fileName,
      mimeType,
      totalBytes,
      chunkSizeBytes,
      objectPrefix: params.objectPrefix ?? 'admin-uploads',
      metadata: params.metadata ?? {},
    }),
  });

  const presignJson = (await presignRes.json()) as {
    ok?: boolean;
    error?: string;
    uploadId?: string;
    provider?: 'gcs-v4' | 'signed-local-stream';
    chunks?: ClientSignedChunkTarget[];
  };

  if (!presignRes.ok || !presignJson.ok || !presignJson.uploadId || !presignJson.chunks) {
    throw new Error(presignJson.error || `Pre-sign request failed (HTTP ${presignRes.status}).`);
  }

  const { uploadId, provider = 'signed-local-stream', chunks } = presignJson;
  let uploadedBytes = 0;
  let completedChunks = 0;

  // Step 2: Stream 5MB–10MB slices directly via PUT (bounded concurrency = 2 to avoid browser socket saturation)
  let nextIdx = 0;
  const CONCURRENCY = Math.min(2, chunks.length);

  const workerLoop = async () => {
    while (nextIdx < chunks.length) {
      const idx = nextIdx;
      nextIdx += 1;
      const target = chunks[idx];
      if (!target) continue;

      const slice = params.file.slice(target.startByte, target.endByte);
      const targetUrl =
        target.uploadUrl.startsWith('http://') || target.uploadUrl.startsWith('https://')
          ? target.uploadUrl
          : `${apiBase}${target.uploadUrl}`;

      await putChunkWithRetry(targetUrl, target.headers, slice, 3);

      uploadedBytes += target.contentLength;
      completedChunks += 1;
      const uploadPct = Math.min(
        78,
        5 + Math.round((uploadedBytes / Math.max(1, totalBytes)) * 73)
      );
      params.onProgress?.({
        phase: 'streaming-chunks',
        uploadedBytes,
        totalBytes,
        completedChunks,
        totalChunks: chunks.length,
        percent: uploadPct,
        provider,
        stageMessage: `Streamed chunk ${completedChunks}/${chunks.length} (${(
          uploadedBytes /
          (1024 * 1024)
        ).toFixed(1)} MB)...`,
      });
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => workerLoop()));

  // Step 3: Finalize Aggregation & Trigger Pub/Sub Event Queue (202 Accepted)
  params.onProgress?.({
    phase: 'finalizing',
    uploadedBytes: totalBytes,
    totalBytes,
    completedChunks: chunks.length,
    totalChunks: chunks.length,
    percent: 82,
    provider,
    stageMessage: 'Aggregating chunks & publishing gcs.object.finalized event...',
  });

  const completeRes = await fetch(`${apiBase}/api/ingestion/complete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ uploadId }),
  });

  const completeJson = (await completeRes.json()) as {
    ok?: boolean;
    error?: string;
    jobId?: string;
    assetUrl?: string;
  };

  if (!completeRes.ok || !completeJson.ok || !completeJson.jobId) {
    throw new Error(completeJson.error || `Finalize request failed (HTTP ${completeRes.status}).`);
  }

  const jobId = completeJson.jobId;
  const assetUrl = completeJson.assetUrl || '';

  if (params.waitForWorker === false) {
    const quickJob = await fetchSingleIngestionJob(jobId, idToken);
    return {
      uploadId,
      jobId,
      provider,
      assetUrl,
      job: quickJob,
      extractedAssets: quickJob.extractedAssets,
    };
  }

  // Step 4: Poll Async Worker Node until Completed or Failed
  const pollStartedAt = Date.now();
  const MAX_POLL_MS = 180_000;

  while (Date.now() - pollStartedAt < MAX_POLL_MS) {
    const job = await fetchSingleIngestionJob(jobId, idToken);
    const uiPct = Math.min(99, 82 + Math.round((job.progressPercent / 100) * 17));

    params.onProgress?.({
      phase: job.status === 'completed' ? 'completed' : 'worker-processing',
      uploadedBytes: totalBytes,
      totalBytes,
      completedChunks: chunks.length,
      totalChunks: chunks.length,
      percent: job.status === 'completed' ? 100 : uiPct,
      provider,
      jobId,
      stageMessage: job.stageMessage,
    });

    if (job.status === 'completed') {
      return {
        uploadId,
        jobId,
        provider,
        assetUrl: job.extractedAssets[0]?.downloadUrl || assetUrl,
        job,
        extractedAssets: job.extractedAssets,
      };
    }

    if (job.status === 'failed') {
      throw new Error(job.error || 'Background ingestion worker failed.');
    }

    await new Promise((r) => setTimeout(r, 350));
  }

  throw new Error('Background worker is still processing this bundle. Check the Worker Queue panel.');
}

export async function fetchSingleIngestionJob(
  jobId: string,
  idToken?: string
): Promise<ClientIngestionJob> {
  const apiBase = getApiBase();
  const token = idToken ?? (await getFreshAdminIdToken());
  const res = await fetch(`${apiBase}/api/ingestion/jobs/${encodeURIComponent(jobId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = (await res.json()) as { ok?: boolean; error?: string; job?: ClientIngestionJob };
  if (!res.ok || !json.ok || !json.job) {
    throw new Error(json.error || `Failed to fetch worker job (HTTP ${res.status}).`);
  }
  return json.job;
}

export async function fetchIngestionQueueStatus(idToken?: string): Promise<{
  stats: IngestionWorkerStats;
  jobs: ClientIngestionJob[];
}> {
  const apiBase = getApiBase();
  const token = idToken ?? (await getFreshAdminIdToken());
  const res = await fetch(`${apiBase}/api/ingestion/jobs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = (await res.json()) as {
    ok?: boolean;
    error?: string;
    stats?: IngestionWorkerStats;
    jobs?: ClientIngestionJob[];
  };
  if (!res.ok || !json.ok || !json.stats || !json.jobs) {
    throw new Error(json.error || `Failed to load worker queue (HTTP ${res.status}).`);
  }
  return { stats: json.stats, jobs: json.jobs };
}

export async function retryIngestionWorkerJob(
  jobId: string,
  idToken?: string
): Promise<ClientIngestionJob> {
  const apiBase = getApiBase();
  const token = idToken ?? (await getFreshAdminIdToken());
  const res = await fetch(`${apiBase}/api/ingestion/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = (await res.json()) as { ok?: boolean; error?: string; job?: ClientIngestionJob };
  if (!res.ok || !json.ok || !json.job) {
    throw new Error(json.error || `Failed to retry worker job (HTTP ${res.status}).`);
  }
  return json.job;
}
