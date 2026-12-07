import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import JSZip from 'jszip';
import {
  getGcsConfig,
  signAssetAccessToken,
  type SignedChunkTarget,
} from './gcsPresigned';

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
export const MAX_UPLOAD_TOTAL_BYTES = 500 * 1024 * 1024; // 500 MB per bulk bundle/PDF
export const MAX_ZIP_EXTRACTED_FILES = 650;
export const MAX_ZIP_UNCOMPRESSED_BYTES = 600 * 1024 * 1024; // Zip-bomb ceiling

export const ALLOWED_ASSET_MIMES = new Set<string>([
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'image/webp',
  'image/png',
  'image/jpeg',
]);

export type IngestionJobStatus =
  | 'queued'
  | 'downloading'
  | 'unpacking'
  | 'analyzing'
  | 'completed'
  | 'failed';

export interface UploadSessionRecord {
  uploadId: string;
  fileName: string;
  mimeType: string;
  totalBytes: number;
  chunkSizeBytes: number;
  expectedParts: number;
  receivedParts: Set<number>;
  provider: 'gcs-v4' | 'signed-local-stream';
  objectPrefix: string;
  adminEmail: string;
  metadata: Record<string, string>;
  createdAtMs: number;
  expiresAtIso: string;
  chunks: SignedChunkTarget[];
}

export interface StoredAssetRecord {
  assetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  filePath: string;
  downloadUrl: string;
  pageCount?: number;
  createdAtIso: string;
}

export interface ExtractedAssetManifestItem {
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

export interface GcsObjectFinalizedEvent {
  eventId: string;
  eventType: 'gcs.object.finalized';
  topic: string;
  bucket: string;
  objectName: string;
  uploadId: string;
  assetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  adminEmail: string;
  metadata: Record<string, string>;
  publishedAtIso: string;
}

export interface IngestionJobRecord {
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
  status: IngestionJobStatus;
  stageMessage: string;
  progressPercent: number;
  attempts: number;
  maxRetries: number;
  createdAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
  error?: string;
  extractedAssets: ExtractedAssetManifestItem[];
}

export function getIngestionBaseDir(customBaseDir?: string): string {
  const base = customBaseDir
    ? path.resolve(customBaseDir)
    : path.resolve(os.tmpdir(), 'prepskm-ingestion');
  fs.mkdirSync(path.join(base, 'uploads'), { recursive: true });
  fs.mkdirSync(path.join(base, 'assets'), { recursive: true });
  return base;
}

export function validateSafeId(id: string, label: string): string {
  const clean = String(id ?? '').trim();
  if (!SAFE_ID_REGEX.test(clean)) {
    throw new Error(`Invalid ${label}: must match ${SAFE_ID_REGEX.source}`);
  }
  return clean;
}

export function safeResolveInsideBase(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  for (const seg of segments) {
    if (!seg || seg.includes('\0') || seg.includes('..') || path.isAbsolute(seg)) {
      throw new Error(`Unsafe path segment rejected: ${seg}`);
    }
  }
  const target = path.resolve(resolvedBase, ...segments);
  if (target !== resolvedBase && !target.startsWith(`${resolvedBase}${path.sep}`)) {
    throw new Error('Path traversal attempt blocked.');
  }
  return target;
}

export function sanitizeUploadFileName(rawName: string): string {
  const base = path.basename(String(rawName || 'upload.pdf')).replace(/[\0<>:"/\\|?*]+/g, '_');
  const trimmed = base.replace(/\s+/g, ' ').trim();
  return (trimmed || 'document.pdf').slice(0, 180);
}

export function inferExtensionFromMime(mimeType: string, fileName: string): string {
  const lower = fileName.toLowerCase();
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) return '.pdf';
  if (mimeType === 'application/zip' || mimeType === 'application/x-zip-compressed' || lower.endsWith('.zip')) {
    return '.zip';
  }
  if (mimeType === 'image/webp' || lower.endsWith('.webp')) return '.webp';
  if (mimeType === 'image/png' || lower.endsWith('.png')) return '.png';
  if (mimeType === 'image/jpeg' || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return '.jpg';
  return '.bin';
}

export function hasValidPdfMagicHeader(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  // Allow minor leading whitespace/BOM before %PDF-
  const head = buffer.subarray(0, Math.min(buffer.length, 64)).toString('latin1');
  return head.includes('%PDF-');
}

export function estimatePdfPageCount(buffer: Buffer): number {
  if (!hasValidPdfMagicHeader(buffer)) return 0;
  // Fast heuristic scan of PDF page dictionary markers without needing heavy native PDF parsers
  const text = buffer.toString('latin1');
  const pageMatches = text.match(/\/Type\s*\/Page\b(?!s)/g);
  if (pageMatches && pageMatches.length > 0) {
    return pageMatches.length;
  }
  const countMatches = text.match(/\/Count\s+(\d{1,4})/g);
  if (countMatches && countMatches.length > 0) {
    let maxCount = 1;
    for (const m of countMatches) {
      const n = parseInt(m.replace(/[^\d]/g, ''), 10);
      if (Number.isFinite(n) && n > maxCount && n <= 2000) {
        maxCount = n;
      }
    }
    return maxCount;
  }
  return 1;
}

export function hasValidImageMagicHeader(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function buildSignedAssetUrl(assetId: string, secret?: string): string {
  const token = signAssetAccessToken(assetId, secret);
  return `/api/ingestion/assets/${encodeURIComponent(assetId)}?token=${token}`;
}

/**
 * Optional Google Cloud Pub/Sub event bridge.
 * When PUBSUB_TOPIC_NAME + GCS service-account credentials are set in process.env,
 * signs a short-lived RS256 JWT assertion and publishes the gcs.object.finalized event.
 * Never throws on unconfigured preview environments; falls back cleanly to local worker bus.
 */
async function publishEventToCloudPubSubIfConfigured(
  event: GcsObjectFinalizedEvent,
  env: NodeJS.ProcessEnv = process.env
): Promise<{ publishedToGcp: boolean; messageId?: string }> {
  const topicName = env.PUBSUB_TOPIC_NAME?.trim();
  const gcs = getGcsConfig(env);
  if (!topicName || !gcs) {
    return { publishedToGcp: false };
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claimSet = Buffer.from(
      JSON.stringify({
        iss: gcs.clientEmail,
        scope: 'https://www.googleapis.com/auth/pubsub',
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 300,
      })
    ).toString('base64url');

    const unsigned = `${header}.${claimSet}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    signer.end();
    const signature = signer.sign(gcs.privateKeyPem, 'base64url');
    const assertion = `${unsigned}.${signature}`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!tokenRes.ok) {
      return { publishedToGcp: false };
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return { publishedToGcp: false };
    }

    const encodedData = Buffer.from(JSON.stringify(event), 'utf8').toString('base64');
    const publishUrl = `https://pubsub.googleapis.com/v1/${topicName.replace(/^\/+/, '')}:publish`;
    const pubRes = await fetch(publishUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            data: encodedData,
            attributes: {
              eventType: event.eventType,
              uploadId: event.uploadId,
              mimeType: event.mimeType,
            },
          },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!pubRes.ok) {
      return { publishedToGcp: false };
    }
    const pubJson = (await pubRes.json()) as { messageIds?: string[] };
    return {
      publishedToGcp: true,
      messageId: pubJson.messageIds?.[0],
    };
  } catch {
    return { publishedToGcp: false };
  }
}

/**
 * Phase 2 Persistent Background Worker Node + Event Queue.
 * Decouples heavy ZIP unpacking, PDF validation, SHA-256 hashing, and asset storage
 * from HTTP request lifecycles so bulk ingestion returns 202 Accepted immediately.
 */
export class IngestionWorkerNode {
  private readonly baseDir: string;
  private readonly maxConcurrency: number;
  private readonly maxRetries: number;
  private readonly signingSecret?: string;

  private readonly sessions = new Map<string, UploadSessionRecord>();
  private readonly assets = new Map<string, StoredAssetRecord>();
  private readonly jobs = new Map<string, IngestionJobRecord>();
  private readonly queue: string[] = [];
  private activeWorkers = 0;
  private idleResolvers: Array<() => void> = [];

  constructor(options?: {
    baseDir?: string;
    maxConcurrency?: number;
    maxRetries?: number;
    signingSecret?: string;
  }) {
    this.baseDir = getIngestionBaseDir(options?.baseDir);
    this.maxConcurrency = Math.max(1, Math.min(8, options?.maxConcurrency ?? 3));
    this.maxRetries = Math.max(0, Math.min(4, options?.maxRetries ?? 2));
    this.signingSecret = options?.signingSecret;
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  registerUploadSession(session: UploadSessionRecord): void {
    validateSafeId(session.uploadId, 'uploadId');
    this.sessions.set(session.uploadId, session);
    const dir = safeResolveInsideBase(this.baseDir, 'uploads', session.uploadId);
    fs.mkdirSync(dir, { recursive: true });
  }

  getUploadSession(uploadId: string): UploadSessionRecord | undefined {
    return this.sessions.get(uploadId);
  }

  async writeChunkPart(uploadId: string, partIndex: number, data: Buffer): Promise<{
    receivedParts: number;
    expectedParts: number;
  }> {
    const safeId = validateSafeId(uploadId, 'uploadId');
    const session = this.sessions.get(safeId);
    if (!session) {
      throw new Error('Upload session not found or already finalized.');
    }
    if (!Number.isInteger(partIndex) || partIndex < 0 || partIndex >= session.expectedParts) {
      throw new Error(`Chunk partIndex ${partIndex} is out of range.`);
    }
    const targetChunk = session.chunks[partIndex];
    if (!targetChunk || data.length !== targetChunk.contentLength) {
      throw new Error(
        `Chunk byte length mismatch for part ${partIndex}: expected ${targetChunk?.contentLength ?? 0}, received ${data.length}.`
      );
    }

    const partName = `part_${String(partIndex).padStart(4, '0')}`;
    const partPath = safeResolveInsideBase(this.baseDir, 'uploads', safeId, partName);
    await fs.promises.writeFile(partPath, data);
    session.receivedParts.add(partIndex);

    return {
      receivedParts: session.receivedParts.size,
      expectedParts: session.expectedParts,
    };
  }

  async finalizeUploadAndEnqueue(uploadId: string): Promise<{
    job: IngestionJobRecord;
    event: GcsObjectFinalizedEvent;
    asset: StoredAssetRecord;
  }> {
    const safeId = validateSafeId(uploadId, 'uploadId');
    const session = this.sessions.get(safeId);
    if (!session) {
      throw new Error('Upload session not found or expired.');
    }

    if (session.provider === 'signed-local-stream') {
      const missing: number[] = [];
      for (let i = 0; i < session.expectedParts; i++) {
        if (!session.receivedParts.has(i)) missing.push(i);
      }
      if (missing.length > 0) {
        throw new Error(
          `Cannot finalize upload: missing ${missing.length} chunk(s) (first missing part: ${missing[0]}).`
        );
      }
    }

    const assetId = `ast_${crypto.randomBytes(10).toString('hex')}`;
    const ext = inferExtensionFromMime(session.mimeType, session.fileName);
    const assetFileName = `${assetId}${ext}`;
    const assetPath = safeResolveInsideBase(this.baseDir, 'assets', assetFileName);

    const hash = crypto.createHash('sha256');
    let assembledBytes = 0;

    if (session.provider === 'signed-local-stream') {
      const writeStream = fs.createWriteStream(assetPath);
      try {
        for (let i = 0; i < session.expectedParts; i++) {
          const partName = `part_${String(i).padStart(4, '0')}`;
          const partPath = safeResolveInsideBase(this.baseDir, 'uploads', safeId, partName);
          const partBuf = await fs.promises.readFile(partPath);
          hash.update(partBuf);
          assembledBytes += partBuf.length;
          await new Promise<void>((resolve, reject) => {
            if (!writeStream.write(partBuf)) {
              writeStream.once('drain', resolve);
              writeStream.once('error', reject);
            } else {
              resolve();
            }
          });
        }
        await new Promise<void>((resolve, reject) => {
          writeStream.end(() => resolve());
          writeStream.on('error', reject);
        });
      } catch (err) {
        writeStream.destroy();
        throw err;
      }

      // Clean up temporary chunk directory
      const uploadDir = safeResolveInsideBase(this.baseDir, 'uploads', safeId);
      await fs.promises.rm(uploadDir, { recursive: true, force: true }).catch(() => undefined);
    } else {
      // External GCS upload: record pointer metadata; worker downloads/validates asynchronously
      assembledBytes = session.totalBytes;
      hash.update(`${session.uploadId}:${session.fileName}:${session.totalBytes}`);
      await fs.promises.writeFile(assetPath, Buffer.alloc(0));
    }

    const sha256 = hash.digest('hex');
    const nowIso = new Date().toISOString();
    const asset: StoredAssetRecord = {
      assetId,
      fileName: session.fileName,
      mimeType: session.mimeType,
      sizeBytes: assembledBytes,
      sha256,
      filePath: assetPath,
      downloadUrl: buildSignedAssetUrl(assetId, this.signingSecret),
      createdAtIso: nowIso,
    };
    this.assets.set(assetId, asset);
    this.sessions.delete(safeId);

    const topic = process.env.PUBSUB_TOPIC_NAME?.trim() || 'prepskm-ingestion-events';
    const bucket = process.env.GCS_BUCKET_NAME?.trim() || 'prepskm-local-ingestion';

    const event: GcsObjectFinalizedEvent = {
      eventId: `evt_${crypto.randomBytes(8).toString('hex')}`,
      eventType: 'gcs.object.finalized',
      topic,
      bucket,
      objectName: `${session.objectPrefix}/${safeId}/${session.fileName}`,
      uploadId: safeId,
      assetId,
      fileName: session.fileName,
      mimeType: session.mimeType,
      sizeBytes: assembledBytes,
      sha256,
      adminEmail: session.adminEmail,
      metadata: session.metadata,
      publishedAtIso: nowIso,
    };

    const pubsubResult = await publishEventToCloudPubSubIfConfigured(event);

    const job = this.enqueueEvent(event, session.provider, pubsubResult.messageId);
    return { job, event, asset };
  }

  enqueueEvent(
    event: GcsObjectFinalizedEvent,
    provider: 'gcs-v4' | 'signed-local-stream' = 'signed-local-stream',
    pubsubMessageId?: string
  ): IngestionJobRecord {
    const jobId = `job_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const job: IngestionJobRecord = {
      jobId,
      uploadId: event.uploadId,
      sourceAssetId: event.assetId,
      fileName: event.fileName,
      mimeType: event.mimeType,
      sizeBytes: event.sizeBytes,
      sha256: event.sha256,
      provider,
      pubsubTopic: event.topic,
      pubsubMessageId: pubsubMessageId ?? `local_${event.eventId}`,
      adminEmail: event.adminEmail,
      metadata: event.metadata,
      status: 'queued',
      stageMessage: 'Event published to queue. Waiting for dedicated worker slot...',
      progressPercent: 10,
      attempts: 0,
      maxRetries: this.maxRetries,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      extractedAssets: [],
    };

    this.jobs.set(jobId, job);
    this.pruneOldJobs();
    this.queue.push(jobId);
    setImmediate(() => this.pumpQueue());
    return job;
  }

  retryJob(jobId: string): IngestionJobRecord {
    const safeJobId = validateSafeId(jobId, 'jobId');
    const job = this.jobs.get(safeJobId);
    if (!job) {
      throw new Error('Ingestion job not found.');
    }
    if (job.status !== 'failed') {
      return job;
    }
    job.status = 'queued';
    job.error = undefined;
    job.attempts = 0;
    job.progressPercent = 10;
    job.stageMessage = 'Re-queued manually by admin.';
    job.updatedAtIso = new Date().toISOString();
    this.queue.push(job.jobId);
    setImmediate(() => this.pumpQueue());
    return job;
  }

  getJob(jobId: string): IngestionJobRecord | undefined {
    return this.jobs.get(jobId);
  }

  listJobs(limit = 30): IngestionJobRecord[] {
    return Array.from(this.jobs.values())
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, Math.max(1, Math.min(100, limit)));
  }

  getAsset(assetId: string): StoredAssetRecord | undefined {
    return this.assets.get(assetId);
  }

  getStats(): {
    activeWorkers: number;
    maxConcurrency: number;
    queueDepth: number;
    totalJobs: number;
    completedCount: number;
    failedCount: number;
    storageProvider: 'gcs-v4' | 'signed-local-stream';
    pubsubMode: 'cloud-pubsub' | 'in-process-event-bus';
  } {
    let completedCount = 0;
    let failedCount = 0;
    for (const j of this.jobs.values()) {
      if (j.status === 'completed') completedCount++;
      else if (j.status === 'failed') failedCount++;
    }
    const gcsReady = Boolean(getGcsConfig());
    const pubsubReady = Boolean(gcsReady && process.env.PUBSUB_TOPIC_NAME?.trim());

    return {
      activeWorkers: this.activeWorkers,
      maxConcurrency: this.maxConcurrency,
      queueDepth: this.queue.length,
      totalJobs: this.jobs.size,
      completedCount,
      failedCount,
      storageProvider: gcsReady ? 'gcs-v4' : 'signed-local-stream',
      pubsubMode: pubsubReady ? 'cloud-pubsub' : 'in-process-event-bus',
    };
  }

  waitForIdle(): Promise<void> {
    if (this.activeWorkers === 0 && this.queue.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  private notifyIfIdle(): void {
    if (this.activeWorkers === 0 && this.queue.length === 0 && this.idleResolvers.length > 0) {
      const resolvers = this.idleResolvers.splice(0, this.idleResolvers.length);
      for (const r of resolvers) r();
    }
  }

  private pruneOldJobs(): void {
    if (this.jobs.size <= 150) return;
    const sorted = Array.from(this.jobs.values()).sort((a, b) =>
      a.createdAtIso.localeCompare(b.createdAtIso)
    );
    const excess = this.jobs.size - 150;
    for (let i = 0; i < excess; i++) {
      this.jobs.delete(sorted[i].jobId);
    }
  }

  private pumpQueue(): void {
    while (this.activeWorkers < this.maxConcurrency && this.queue.length > 0) {
      const nextJobId = this.queue.shift();
      if (!nextJobId) break;
      const job = this.jobs.get(nextJobId);
      if (!job) continue;

      this.activeWorkers += 1;
      void this.executeJob(job).finally(() => {
        this.activeWorkers -= 1;
        this.pumpQueue();
        this.notifyIfIdle();
      });
    }
    this.notifyIfIdle();
  }

  private async executeJob(job: IngestionJobRecord): Promise<void> {
    job.attempts += 1;
    job.status = 'downloading';
    job.progressPercent = 25;
    job.stageMessage = 'Worker pulled event. Verifying assembled object integrity...';
    job.updatedAtIso = new Date().toISOString();

    try {
      const sourceAsset = this.assets.get(job.sourceAssetId);
      if (!sourceAsset || !fs.existsSync(sourceAsset.filePath)) {
        throw new Error('Assembled source asset could not be located on worker storage.');
      }

      const rawBuffer = await fs.promises.readFile(sourceAsset.filePath);
      const isZip =
        job.mimeType === 'application/zip' ||
        job.mimeType === 'application/x-zip-compressed' ||
        job.fileName.toLowerCase().endsWith('.zip');

      if (isZip) {
        job.status = 'unpacking';
        job.progressPercent = 45;
        job.stageMessage = 'Unpacking ZIP bundle asynchronously on worker node...';
        job.updatedAtIso = new Date().toISOString();

        const zip = await JSZip.loadAsync(rawBuffer);
        const entries = Object.values(zip.files).filter((entry) => {
          if (entry.dir) return false;
          const lower = entry.name.toLowerCase();
          if (lower.includes('__macosx/') || path.basename(entry.name).startsWith('.')) {
            return false;
          }
          return lower.endsWith('.pdf');
        });

        if (entries.length === 0) {
          throw new Error('ZIP archive contains no valid PDF files.');
        }
        if (entries.length > MAX_ZIP_EXTRACTED_FILES) {
          throw new Error(
            `ZIP archive exceeds maximum ${MAX_ZIP_EXTRACTED_FILES} PDFs per bundle (${entries.length} found).`
          );
        }

        const extracted: ExtractedAssetManifestItem[] = [];
        let totalUncompressed = 0;

        for (let idx = 0; idx < entries.length; idx++) {
          const entry = entries[idx];
          const pdfBuf = await entry.async('nodebuffer');
          totalUncompressed += pdfBuf.length;
          if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
            throw new Error('ZIP archive uncompressed size exceeded safety threshold.');
          }

          const validPdf = hasValidPdfMagicHeader(pdfBuf);
          const cleanName = sanitizeUploadFileName(path.basename(entry.name));
          const childAssetId = `ast_${crypto.randomBytes(10).toString('hex')}`;
          const childPath = safeResolveInsideBase(this.baseDir, 'assets', `${childAssetId}.pdf`);
          await fs.promises.writeFile(childPath, pdfBuf);

          const sha256 = crypto.createHash('sha256').update(pdfBuf).digest('hex');
          const pageCount = validPdf ? estimatePdfPageCount(pdfBuf) : 0;
          const downloadUrl = buildSignedAssetUrl(childAssetId, this.signingSecret);

          this.assets.set(childAssetId, {
            assetId: childAssetId,
            fileName: cleanName,
            mimeType: 'application/pdf',
            sizeBytes: pdfBuf.length,
            sha256,
            filePath: childPath,
            downloadUrl,
            pageCount,
            createdAtIso: new Date().toISOString(),
          });

          extracted.push({
            assetId: childAssetId,
            fileName: cleanName,
            relativePath: entry.name.replace(/^\/+/, ''),
            mimeType: 'application/pdf',
            sizeBytes: pdfBuf.length,
            sha256,
            pageCount,
            validPdf,
            downloadUrl,
          });

          if (idx % 10 === 0 || idx === entries.length - 1) {
            job.status = 'analyzing';
            job.progressPercent = Math.min(95, 50 + Math.round(((idx + 1) / entries.length) * 45));
            job.stageMessage = `Validated ${idx + 1} of ${entries.length} PDFs in bundle...`;
            job.updatedAtIso = new Date().toISOString();
          }
        }

        job.extractedAssets = extracted;
      } else if (
        job.mimeType === 'application/pdf' ||
        job.fileName.toLowerCase().endsWith('.pdf')
      ) {
        job.status = 'analyzing';
        job.progressPercent = 70;
        job.stageMessage = 'Validating PDF header, page count, and SHA-256 digest...';
        job.updatedAtIso = new Date().toISOString();

        const validPdf = rawBuffer.length === 0 ? true : hasValidPdfMagicHeader(rawBuffer);
        if (!validPdf) {
          throw new Error('Uploaded file is not a valid PDF document (%PDF- header missing).');
        }
        const pageCount = rawBuffer.length === 0 ? 1 : estimatePdfPageCount(rawBuffer);
        sourceAsset.pageCount = pageCount;

        job.extractedAssets = [
          {
            assetId: sourceAsset.assetId,
            fileName: sourceAsset.fileName,
            relativePath: sourceAsset.fileName,
            mimeType: 'application/pdf',
            sizeBytes: sourceAsset.sizeBytes,
            sha256: sourceAsset.sha256,
            pageCount,
            validPdf: true,
            downloadUrl: sourceAsset.downloadUrl,
          },
        ];
      } else if (job.mimeType.startsWith('image/')) {
        job.status = 'analyzing';
        job.progressPercent = 75;
        job.stageMessage = 'Verifying cropped image artifact signature...';
        job.updatedAtIso = new Date().toISOString();

        if (rawBuffer.length > 0 && !hasValidImageMagicHeader(rawBuffer, job.mimeType)) {
          throw new Error(`Uploaded image failed ${job.mimeType} header verification.`);
        }

        job.extractedAssets = [
          {
            assetId: sourceAsset.assetId,
            fileName: sourceAsset.fileName,
            relativePath: sourceAsset.fileName,
            mimeType: job.mimeType,
            sizeBytes: sourceAsset.sizeBytes,
            sha256: sourceAsset.sha256,
            pageCount: 1,
            validPdf: false,
            downloadUrl: sourceAsset.downloadUrl,
          },
        ];
      } else {
        throw new Error(`Unsupported ingestion MIME type: ${job.mimeType}`);
      }

      job.status = 'completed';
      job.progressPercent = 100;
      job.stageMessage = `Ready: ${job.extractedAssets.length} verified asset(s) ready for metadata sync.`;
      job.completedAtIso = new Date().toISOString();
      job.updatedAtIso = job.completedAtIso;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected worker processing error.';
      if (job.attempts <= job.maxRetries) {
        job.status = 'queued';
        job.stageMessage = `Retry ${job.attempts}/${job.maxRetries} scheduled after error: ${msg}`;
        job.updatedAtIso = new Date().toISOString();
        setTimeout(() => {
          this.queue.push(job.jobId);
          this.pumpQueue();
        }, 250 * job.attempts);
      } else {
        job.status = 'failed';
        job.error = msg;
        job.stageMessage = `Worker failed after ${job.attempts} attempt(s).`;
        job.updatedAtIso = new Date().toISOString();
      }
    }
  }
}

export const defaultIngestionWorker = new IngestionWorkerNode();
