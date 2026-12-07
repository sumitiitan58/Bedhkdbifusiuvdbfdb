import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import {
  buildPresignedChunkTargets,
  DEFAULT_CHUNK_SIZE_BYTES,
  MAX_CHUNK_SIZE_BYTES,
  MIN_CHUNK_SIZE_BYTES,
  verifyAssetAccessToken,
  verifyChunkStreamSignature,
} from './gcsPresigned';
import {
  ALLOWED_ASSET_MIMES,
  defaultIngestionWorker,
  IngestionWorkerNode,
  MAX_UPLOAD_TOTAL_BYTES,
  sanitizeUploadFileName,
  validateSafeId,
  type GcsObjectFinalizedEvent,
} from './workerQueue';

const AUTHORIZED_ADMIN_EMAILS = new Set<string>([
  'saurav586kumar@gmail.com',
  'rahuldhi638@gmail.com',
  'sumitk31207@gmail.com',
]);

interface CachedAdminAuth {
  email: string;
  uid: string;
  expiresAtMs: number;
}

const VERIFIED_TOKEN_CACHE = new Map<string, CachedAdminAuth>();
const TOKEN_CACHE_TTL_MS = 2 * 60 * 1000;

function readFirebaseWebApiKey(): string {
  const fromEnv = process.env.FIREBASE_WEB_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
    return parsed.apiKey?.trim() || '';
  } catch {
    return '';
  }
}

export interface AuthenticatedAdminRequest extends Request {
  adminAuth?: {
    email: string;
    uid: string;
  };
}

/**
 * Verifies a Firebase Auth ID token server-side via Google Identity Toolkit
 * (no Admin SDK IAM requirements on Starter Tier) and checks the Admin Gmail allowlist.
 */
export async function verifyAdminFirebaseBearerToken(
  authHeader: string | undefined
): Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }> {
  const raw = (authHeader || '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required: missing Admin Bearer token.',
    };
  }

  const idToken = raw.slice(7).trim();
  if (idToken.length < 24 || idToken.length > 8192) {
    return { ok: false, status: 401, error: 'Malformed Admin authentication token.' };
  }

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = VERIFIED_TOKEN_CACHE.get(tokenHash);
  if (cached && Date.now() < cached.expiresAtMs) {
    return { ok: true, email: cached.email, uid: cached.uid };
  }

  const apiKey = readFirebaseWebApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Firebase Web API key is not configured on the server.',
    };
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6000),
      }
    );

    if (!lookupRes.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid or expired Firebase Admin session token.',
      };
    }

    const payload = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = payload.users?.[0];
    const email = (account?.email || '').trim().toLowerCase();
    const uid = (account?.localId || '').trim();

    if (!email || !uid || account?.emailVerified === false) {
      return {
        ok: false,
        status: 403,
        error: 'Verified email address is required for admin ingestion.',
      };
    }

    if (!AUTHORIZED_ADMIN_EMAILS.has(email)) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: Admin Gmail authorization required for bulk ingestion.',
      };
    }

    if (VERIFIED_TOKEN_CACHE.size >= 100) {
      const oldest = VERIFIED_TOKEN_CACHE.keys().next().value;
      if (oldest) VERIFIED_TOKEN_CACHE.delete(oldest);
    }
    VERIFIED_TOKEN_CACHE.set(tokenHash, {
      email,
      uid,
      expiresAtMs: Date.now() + TOKEN_CACHE_TTL_MS,
    });

    return { ok: true, email, uid };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'Could not verify Admin session with Firebase Identity service.',
    };
  }
}

export interface IngestionRouterOptions {
  worker?: IngestionWorkerNode;
  verifyAdmin?: (
    authHeader: string | undefined
  ) => Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }>;
}

export function createIngestionRouter(options?: IngestionRouterOptions): Router {
  const router = express.Router();
  const worker = options?.worker ?? defaultIngestionWorker;
  const verifyAdmin = options?.verifyAdmin ?? verifyAdminFirebaseBearerToken;

  const requireAdmin = async (
    req: AuthenticatedAdminRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const check = await verifyAdmin(req.headers.authorization);
    if (!check.ok) {
      res.status(check.status).json({ ok: false, error: check.error });
      return;
    }
    req.adminAuth = { email: check.email, uid: check.uid };
    next();
  };

  /**
   * Phase 1A: Authenticate Admin & Generate 15-Minute Pre-Signed Chunk URLs (5MB–10MB parts).
   */
  router.post('/presign', requireAdmin, (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        fileName?: unknown;
        mimeType?: unknown;
        totalBytes?: unknown;
        chunkSizeBytes?: unknown;
        objectPrefix?: unknown;
        metadata?: unknown;
      };

      const fileName = sanitizeUploadFileName(String(body.fileName ?? ''));
      const mimeType = String(body.mimeType ?? 'application/pdf').trim().toLowerCase();
      const totalBytes = Number(body.totalBytes);
      const requestedChunk = Number(body.chunkSizeBytes || DEFAULT_CHUNK_SIZE_BYTES);

      if (!ALLOWED_ASSET_MIMES.has(mimeType)) {
        res.status(400).json({
          ok: false,
          error: `Unsupported file type (${mimeType}). Allowed: PDF, ZIP, WebP, PNG, JPEG.`,
        });
        return;
      }

      if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > MAX_UPLOAD_TOTAL_BYTES) {
        res.status(400).json({
          ok: false,
          error: `Invalid file size. Must be between 1 byte and ${Math.round(MAX_UPLOAD_TOTAL_BYTES / (1024 * 1024))} MB.`,
        });
        return;
      }

      const clampedChunkSize = Math.max(
        MIN_CHUNK_SIZE_BYTES,
        Math.min(MAX_CHUNK_SIZE_BYTES, Math.floor(requestedChunk || DEFAULT_CHUNK_SIZE_BYTES))
      );

      const uploadId = `upl_${crypto.randomBytes(10).toString('hex')}`;
      const rawPrefix = String(body.objectPrefix ?? 'admin-uploads').replace(/[^a-zA-Z0-9/_-]/g, '');
      const objectPrefix = rawPrefix.replace(/^\/+|\/+$/g, '') || 'admin-uploads';

      const cleanMeta: Record<string, string> = {};
      if (body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)) {
        for (const [k, v] of Object.entries(body.metadata as Record<string, unknown>)) {
          if (typeof v === 'string' && k.length <= 48) {
            cleanMeta[k] = v.slice(0, 240);
          }
        }
      }

      const signedPlan = buildPresignedChunkTargets({
        uploadId,
        objectPrefix,
        totalBytes,
        chunkSizeBytes: clampedChunkSize,
      });

      worker.registerUploadSession({
        uploadId,
        fileName,
        mimeType,
        totalBytes,
        chunkSizeBytes: clampedChunkSize,
        expectedParts: signedPlan.chunks.length,
        receivedParts: new Set<number>(),
        provider: signedPlan.provider,
        objectPrefix,
        adminEmail: req.adminAuth?.email ?? 'admin',
        metadata: cleanMeta,
        createdAtMs: Date.now(),
        expiresAtIso: signedPlan.expiresAtIso,
        chunks: signedPlan.chunks,
      });

      res.status(200).json({
        ok: true,
        uploadId,
        fileName,
        mimeType,
        totalBytes,
        chunkSizeBytes: clampedChunkSize,
        provider: signedPlan.provider,
        expiresAtIso: signedPlan.expiresAtIso,
        chunks: signedPlan.chunks,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to generate pre-signed chunk URLs.',
      });
    }
  });

  /**
   * Phase 1B: Receive Signed Binary Chunk (5MB–10MB raw octet-stream) with 15-min HMAC verification.
   */
  router.put(
    '/chunks/:uploadId/:partIndex',
    express.raw({ type: 'application/octet-stream', limit: '11mb' }),
    async (req: Request, res: Response) => {
      try {
        const uploadId = validateSafeId(req.params.uploadId, 'uploadId');
        const partIndex = Number(req.params.partIndex);
        const exp = Number(req.query.exp);
        const expectedBytes = Number(req.query.len);
        const sig = String(req.query.sig ?? '');

        if (!Number.isInteger(partIndex) || partIndex < 0) {
          res.status(400).json({ ok: false, error: 'Invalid chunk partIndex.' });
          return;
        }

        const verification = verifyChunkStreamSignature({
          uploadId,
          partIndex,
          expectedBytes,
          exp,
          sig,
        });
        if (!verification.ok) {
          res.status(403).json({ ok: false, error: verification.reason });
          return;
        }

        const chunkBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (chunkBuffer.length !== expectedBytes) {
          res.status(400).json({
            ok: false,
            error: `Chunk byte length mismatch: expected ${expectedBytes} bytes, received ${chunkBuffer.length}.`,
          });
          return;
        }

        const status = await worker.writeChunkPart(uploadId, partIndex, chunkBuffer);
        res.status(200).json({
          ok: true,
          uploadId,
          partIndex,
          bytesWritten: chunkBuffer.length,
          receivedParts: status.receivedParts,
          expectedParts: status.expectedParts,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Chunk upload rejected.';
        res.status(400).json({ ok: false, error: msg });
      }
    }
  );

  /**
   * Phase 2A: Finalize Chunk Aggregation, Publish gcs.object.finalized Event & Return 202 Accepted.
   */
  router.post('/complete', requireAdmin, async (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const uploadId = validateSafeId(String((req.body as { uploadId?: unknown })?.uploadId ?? ''), 'uploadId');
      const { job, event, asset } = await worker.finalizeUploadAndEnqueue(uploadId);

      res.status(202).json({
        ok: true,
        accepted: true,
        jobId: job.jobId,
        status: job.status,
        assetId: asset.assetId,
        assetUrl: asset.downloadUrl,
        eventId: event.eventId,
        pubsubTopic: event.topic,
        pubsubMessageId: job.pubsubMessageId,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not finalize chunked upload.',
      });
    }
  });

  /**
   * Phase 2B: Cloud Pub/Sub Push Webhook Receiver (for production GCS OBJECT_FINALIZE triggers).
   */
  router.post('/pubsub-push', (req: Request, res: Response) => {
    const expectedToken = process.env.PUBSUB_PUSH_TOKEN?.trim();
    if (!expectedToken) {
      res.status(503).json({
        ok: false,
        error: 'Cloud Pub/Sub push webhook token is not configured on this instance.',
      });
      return;
    }

    const suppliedToken = String(req.query.token ?? req.headers['x-pubsub-token'] ?? '').trim();
    const a = Buffer.from(suppliedToken);
    const b = Buffer.from(expectedToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ ok: false, error: 'Unauthorized Pub/Sub push request.' });
      return;
    }

    try {
      const encodedData = String(
        (req.body as { message?: { data?: string; messageId?: string } })?.message?.data ?? ''
      );
      const messageId = (req.body as { message?: { messageId?: string } })?.message?.messageId;
      if (!encodedData) {
        res.status(400).json({ ok: false, error: 'Missing Pub/Sub message data payload.' });
        return;
      }

      const decoded = JSON.parse(
        Buffer.from(encodedData, 'base64').toString('utf8')
      ) as Partial<GcsObjectFinalizedEvent>;

      if (!decoded.uploadId || !decoded.assetId || !decoded.fileName) {
        res.status(400).json({ ok: false, error: 'Incomplete GCS finalized event payload.' });
        return;
      }

      const job = worker.enqueueEvent(
        {
          eventId: decoded.eventId || `evt_${crypto.randomBytes(6).toString('hex')}`,
          eventType: 'gcs.object.finalized',
          topic: decoded.topic || process.env.PUBSUB_TOPIC_NAME || 'prepskm-ingestion-events',
          bucket: decoded.bucket || process.env.GCS_BUCKET_NAME || 'prepskm-ingestion',
          objectName: decoded.objectName || decoded.fileName,
          uploadId: validateSafeId(decoded.uploadId, 'uploadId'),
          assetId: validateSafeId(decoded.assetId, 'assetId'),
          fileName: sanitizeUploadFileName(decoded.fileName),
          mimeType: decoded.mimeType || 'application/pdf',
          sizeBytes: Number(decoded.sizeBytes || 0),
          sha256: String(decoded.sha256 || ''),
          adminEmail: String(decoded.adminEmail || 'pubsub-trigger'),
          metadata: decoded.metadata && typeof decoded.metadata === 'object' ? decoded.metadata : {},
          publishedAtIso: decoded.publishedAtIso || new Date().toISOString(),
        },
        'gcs-v4',
        messageId
      );

      res.status(202).json({ ok: true, jobId: job.jobId, status: job.status });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid Pub/Sub push message.',
      });
    }
  });

  /**
   * Phase 2C: Admin Worker Queue Inspection & Retry Routes.
   */
  router.get('/jobs', requireAdmin, (_req: AuthenticatedAdminRequest, res: Response) => {
    res.status(200).json({
      ok: true,
      stats: worker.getStats(),
      jobs: worker.listJobs(40),
    });
  });

  router.get('/jobs/:jobId', requireAdmin, (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const jobId = validateSafeId(req.params.jobId, 'jobId');
      const job = worker.getJob(jobId);
      if (!job) {
        res.status(404).json({ ok: false, error: 'Ingestion job not found.' });
        return;
      }
      res.status(200).json({ ok: true, job });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Invalid jobId.' });
    }
  });

  router.post(
    '/jobs/:jobId/retry',
    requireAdmin,
    (req: AuthenticatedAdminRequest, res: Response) => {
      try {
        const jobId = validateSafeId(req.params.jobId, 'jobId');
        const job = worker.retryJob(jobId);
        res.status(202).json({ ok: true, job });
      } catch (err) {
        res.status(404).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Could not retry job.',
        });
      }
    }
  );

  /**
   * Signed Asset Delivery Endpoint (with Range streaming for fast PDF.js rendering).
   */
  router.get('/assets/:assetId', (req: Request, res: Response) => {
    try {
      const assetId = validateSafeId(req.params.assetId, 'assetId');
      const token = String(req.query.token ?? '');
      if (!verifyAssetAccessToken(assetId, token)) {
        res.status(403).json({ ok: false, error: 'Invalid or missing signed asset access token.' });
        return;
      }

      const asset = worker.getAsset(assetId);
      if (!asset || !fs.existsSync(asset.filePath)) {
        res.status(404).json({ ok: false, error: 'Ingestion asset not found or expired.' });
        return;
      }

      const safeMime = ALLOWED_ASSET_MIMES.has(asset.mimeType)
        ? asset.mimeType
        : 'application/octet-stream';
      const stat = fs.statSync(asset.filePath);
      const safeDownloadName = sanitizeUploadFileName(asset.fileName).replace(/"/g, '');

      res.setHeader('Content-Type', safeMime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Disposition', `inline; filename="${safeDownloadName}"`);

      const range = req.headers.range;
      if (range && /^bytes=\d*-\d*$/.test(range)) {
        const [rawStart, rawEnd] = range.replace('bytes=', '').split('-');
        const start = rawStart ? parseInt(rawStart, 10) : 0;
        const end = rawEnd ? Math.min(stat.size - 1, parseInt(rawEnd, 10)) : stat.size - 1;
        if (start >= 0 && end >= start && end < stat.size) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(asset.filePath, { start, end }).pipe(res);
          return;
        }
      }

      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(asset.filePath).pipe(res);
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid asset request.' });
    }
  });

  return router;
}
